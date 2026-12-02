import { sanitizeDisplayName } from "./format";
import { parseRank } from "./skill";
import type { UserPatch } from "./store/types";

type Parsed = { patch: UserPatch } | { error: string };

/**
 * Validate the onboarding answers. Shared by the one-time onboarding form and
 * the profile editor so both enforce exactly the same rules.
 *
 * PUBG nicknames are user-supplied and get rendered on the lobby wall, so they
 * go through the same invisible/bidi character strip as the registered
 * username.
 */
export function parseOnboarding(form: FormData): Parsed {
  const pubgName = sanitizeDisplayName(String(form.get("pubgName") ?? ""), "");
  if (pubgName.length < 2) {
    return { error: "Zadej svoji přezdívku v PUBG (aspoň 2 znaky)." };
  }

  const selfRank = parseRank(form.get("selfRank"));
  if (selfRank === null) {
    return { error: "Vyber, jak na tom jsi se skillem." };
  }

  return { patch: { pubgName, selfRank } };
}
