import { parseRank } from "./skill";
import type { UserPatch } from "./store/types";

type Parsed = { patch: UserPatch } | { error: string };

/**
 * Validate the onboarding answers. Shared by the one-time onboarding form and
 * the profile editor so both enforce exactly the same rules. Players are shown
 * by their username everywhere, so the only answer is the self-rated skill.
 */
export function parseOnboarding(form: FormData): Parsed {
  const selfRank = parseRank(form.get("selfRank"));
  if (selfRank === null) {
    return { error: "Vyber, jak na tom jsi se skillem." };
  }

  return { patch: { selfRank } };
}
