import type { DbProfile } from "./types";

export function hasSavedKitchenId(profile: Pick<DbProfile, "display_name" | "avatar"> | null) {
  // Google can supply a display name automatically. Saving Kitchen ID also stores a chef avatar.
  return Boolean(profile?.display_name.trim() && profile.avatar?.trim());
}
