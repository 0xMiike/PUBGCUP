import { useEffect } from "react";
import { useRevalidator } from "react-router";

const POLL_MS = 3000;

/**
 * Re-run the route's loaders every few seconds while `enabled`, so numbers
 * other players change (lobby roster, rating progress, …) show up without a
 * manual reload.
 */
export function useLiveRevalidate(enabled: boolean) {
  const revalidator = useRevalidator();

  useEffect(() => {
    if (!enabled) return;

    const tick = () => {
      // Skip while the tab is hidden or a reload is already in flight.
      if (document.visibilityState !== "visible") return;
      if (revalidator.state !== "idle") return;
      revalidator.revalidate();
    };

    const id = setInterval(tick, POLL_MS);
    // `visibilitychange` covers switching tabs; `focus` covers switching
    // between two separate browser windows side by side, where the tab never
    // actually becomes hidden — on a LAN night people split screens rather
    // than tabs, so both are needed to catch "just refocused".
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
    // `revalidator` is a stable object whose `.state` is read inside the tick.
  }, [enabled, revalidator]);
}
