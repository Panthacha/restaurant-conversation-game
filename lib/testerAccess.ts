// Accounts that skip unlocks (every lesson, the post-test, all pets and wardrobe items) for testing.
// Listed in NEXT_PUBLIC_TESTER_EMAILS (comma-separated) so no address is written into the public
// repository. The check runs in the browser, so it only unlocks screens, never server data.
export const TESTER_EMAILS = (process.env.NEXT_PUBLIC_TESTER_EMAILS ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

export function isTesterEmail(email: string | null | undefined) {
  const normalized = email?.trim().toLowerCase();
  return Boolean(normalized && TESTER_EMAILS.includes(normalized));
}
