import { useEffect } from "react";
import { toast } from "sonner";

import { useT } from "~/lib/i18n";

/**
 * Show an action's `error` / `notice` as a toast (top centre, floating
 * above the page) instead of an inline alert that pushes the layout down.
 * Fires once per result: a new submission returns a new object.
 */
export function useActionToast(result: unknown) {
  const t = useT();
  useEffect(() => {
    if (!result || typeof result !== "object") return;
    const { error, notice } = result as { error?: unknown; notice?: unknown };
    if (typeof error === "string" && error) toast.error(t(error));
    else if (typeof notice === "string" && notice) toast.success(t(notice));
    // Only a new result should fire a toast, not a language switch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);
}
