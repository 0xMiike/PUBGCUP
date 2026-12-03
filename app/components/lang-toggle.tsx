import { useFetcher, useLocation } from "react-router";

import { LANG_LABELS, LANGS, useLang } from "~/lib/i18n";
import styles from "./lang-toggle.module.scss";

/**
 * Two-way switch in the top bar: Čeština ↔ Hantec. Posts to /lang, which
 * stores the choice in a cookie; the app then revalidates and re-renders in
 * the new language without a page reload.
 */
export function LangToggle() {
  const lang = useLang();
  const fetcher = useFetcher();
  const location = useLocation();
  // Show the in-flight choice straight away.
  const pending = fetcher.formData?.get("lang");
  const active = typeof pending === "string" ? pending : lang;

  return (
    <fetcher.Form method="post" action="/lang" className={styles.toggle} aria-label="Jazyk">
      <input type="hidden" name="redirectTo" value={location.pathname + location.search} />
      {LANGS.map((l) => (
        <button
          key={l}
          type="submit"
          name="lang"
          value={l}
          aria-pressed={active === l}
          className={styles.option}
        >
          {l === "cs" ? "CZ" : LANG_LABELS[l]}
        </button>
      ))}
    </fetcher.Form>
  );
}
