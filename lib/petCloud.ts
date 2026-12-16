import type { SupabaseClient } from "@supabase/supabase-js";
import { petById } from "./virtualPetCatalog";
import { freshPetProgress, snapshotPetProgress, useVirtualPetStore, type PetProgress, type VirtualPetState } from "./virtualPetStore";

const TABLE = "pet_progress";
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === "string");
const natural = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

function decode(value: unknown): PetProgress {
  if (!isObject(value) || !natural(value.coins) ||
    typeof value.selectedPetId !== "string" || !strings(value.ownedPetIds) ||
    !strings(value.inventoryItemIds) || !isObject(value.pets) || !isObject(value.equippedByPet) ||
    (value.lastDailyClaim !== null && typeof value.lastDailyClaim !== "string")) {
    throw new Error("Invalid pet save");
  }
  const pets = value.pets;
  if (!Object.hasOwn(pets, value.selectedPetId) || !value.ownedPetIds.length ||
    !value.ownedPetIds.every(id => Object.hasOwn(pets, id)) ||
    !Object.entries(pets).every(([id, pet]) => Object.hasOwn(petById, id) && isObject(pet) &&
      typeof pet.customName === "string" && natural(pet.xp) && natural(pet.level) && pet.level >= 1 && pet.level <= 5 &&
      [pet.hunger, pet.happiness, pet.energy].every(stat => natural(stat) && stat <= 100)) ||
    !Object.values(value.equippedByPet).every(outfit => isObject(outfit) && Object.values(outfit).every(item => typeof item === "string"))) {
    throw new Error("Invalid pet save");
  }
  return snapshotPetProgress(value as unknown as PetProgress);
}

function cloudSnapshot(state: PetProgress): PetProgress {
  const snapshot = snapshotPetProgress(state);
  // Waste positions are temporary room effects, not cross-device progress.
  snapshot.pets = Object.fromEntries(Object.entries(snapshot.pets).map(([id, pet]) => {
    const copy = { ...pet };
    delete copy.wasteAt;
    delete copy.wasteDrops;
    return [id, copy];
  }));
  return snapshot;
}

const fingerprint = (snapshot: PetProgress) => JSON.stringify(snapshot, (_key, value: unknown) =>
  isObject(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
const starterFingerprint = fingerprint(cloudSnapshot(freshPetProgress()));

function relevantChange(a: VirtualPetState, b: VirtualPetState) {
  return a.coins !== b.coins || a.selectedPetId !== b.selectedPetId || a.ownedPetIds !== b.ownedPetIds ||
    a.pets !== b.pets || a.inventoryItemIds !== b.inventoryItemIds ||
    a.equippedByPet !== b.equippedByPet || a.lastDailyClaim !== b.lastDailyClaim;
}

export function connectPetCloud(sb: SupabaseClient, ownerId: string) {
  const store = useVirtualPetStore;
  let stopped = false;
  let applying = false;
  let timer: ReturnType<typeof setTimeout>;
  let running: Promise<void> | undefined;
  let reschedule = false;
  const active = () => !stopped && store.getState().ownerId === ownerId;
  const status = (cloudStatus: VirtualPetState["cloudStatus"]) => {
    if (active() && store.getState().cloudStatus !== cloudStatus) store.setState({ cloudStatus });
  };

  function checkpoint(revision: number, hash: string) {
    store.setState(state => ({ cloudCheckpoints: { ...state.cloudCheckpoints, [ownerId]: { revision, fingerprint: hash } } }));
  }

  async function reconcile() {
    const { data: row, error } = await sb.from(TABLE).select("snapshot, revision")
      .eq("user_id", ownerId).abortSignal(AbortSignal.timeout(7000)).maybeSingle<{ snapshot: unknown; revision: number }>();
    if (!active()) return;
    if (error) throw error;

    const state = store.getState();
    const local = cloudSnapshot(state);
    const localHash = fingerprint(local);
    const base = state.cloudCheckpoints[ownerId];
    if (row) {
      if (!natural(row.revision) || row.revision < 1) throw new Error("Invalid pet save revision");
      const remote = decode(row.snapshot);
      const remoteHash = fingerprint(remote);
      if (remoteHash === localHash) {
        checkpoint(row.revision, localHash);
        status("saved");
        return;
      }
      if (!base || base.revision !== row.revision || localHash === base.fingerprint) {
        const conflict = localHash !== (base?.fingerprint ?? starterFingerprint);
        // Keep the server version if two devices changed the same older save. Save a
        // private local copy of the competing changes rather than overwriting either silently.
        applying = true;
        store.setState({
          ...remote,
          cloudCheckpoints: { ...state.cloudCheckpoints, [ownerId]: { revision: row.revision, fingerprint: remoteHash } },
          cloudBackups: conflict ? { ...state.cloudBackups, [ownerId]: snapshotPetProgress(state) } : state.cloudBackups,
          cloudStatus: conflict ? "conflict" : "saved",
        });
        applying = false;
        return;
      }
    }

    status("saving");
    const write = row
      ? sb.from(TABLE).update({ snapshot: local, revision: row.revision + 1 }).eq("user_id", ownerId).eq("revision", row.revision)
      : sb.from(TABLE).insert({ user_id: ownerId, snapshot: local });
    const { data: saved, error: writeError } = await write.select("revision")
      .abortSignal(AbortSignal.timeout(7000)).maybeSingle<{ revision: number }>();
    if (!active()) return;
    if (writeError?.code === "23505" || (!writeError && !saved)) {
      reschedule = true;
      return;
    }
    if (writeError || !saved) throw writeError ?? new Error("Pet save failed");
    checkpoint(saved.revision, localHash);
    status("saved");
  }

  function schedule(delay: number) {
    clearTimeout(timer);
    if (active()) timer = setTimeout(() => void syncNow(), delay);
  }

  function syncNow() {
    clearTimeout(timer);
    if (running) return running;
    if (!active()) return Promise.resolve();
    reschedule = false;
    running = reconcile().catch(() => status("offline")).finally(() => {
      running = undefined;
      if (reschedule) schedule(750);
    });
    return running;
  }

  function resync() { void syncNow(); }
  function onHidden() {
    if (document.hidden && (store.getState().cloudStatus === "saving" || store.getState().cloudStatus === "offline")) resync();
  }

  status("loading");
  const unsubscribe = store.subscribe((state, prev) => {
    if (!active() || applying || !relevantChange(state, prev) ||
      fingerprint(cloudSnapshot(state)) === fingerprint(cloudSnapshot(prev))) return;
    status("saving");
    if (running) reschedule = true;
    else schedule(600);
  });
  window.addEventListener("online", resync);
  window.addEventListener("focus", resync);
  document.addEventListener("visibilitychange", onHidden);

  return {
    ready: syncNow(),
    async flush() {
      await syncNow();
      if (reschedule && active()) await syncNow();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener("online", resync);
      window.removeEventListener("focus", resync);
      document.removeEventListener("visibilitychange", onHidden);
    },
  };
}
