import { useRouteLoaderData } from "react-router";

import { HANTEC, HANTEC_PATTERNS } from "./hantec";

/**
 * UI language. Czech is the source text everywhere in the code; every other
 * language is a dictionary keyed by that Czech text, so a missing entry just
 * falls back to Czech instead of breaking anything.
 */
export const LANGS = ["cs", "hantec"] as const;
export type Lang = (typeof LANGS)[number];

export const LANG_LABELS: Record<Lang, string> = {
  cs: "Čeština",
  hantec: "Hantec",
};

export const LANG_COOKIE = "lang";

const DICTIONARIES: Record<Lang, Record<string, string> | null> = {
  cs: null,
  hantec: HANTEC,
};

/** Generated text (team names, …) matched by shape rather than listed. */
const PATTERNS: Record<Lang, Array<[RegExp, string]>> = {
  cs: [],
  hantec: HANTEC_PATTERNS,
};

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (LANGS as readonly string[]).includes(value);
}

/** Read the language cookie from a request's Cookie header. */
export function langFromCookieHeader(header: string | null): Lang {
  const match = header?.match(/(?:^|;\s*)lang=([^;]+)/);
  const value = match ? decodeURIComponent(match[1]) : null;
  return isLang(value) ? value : "cs";
}

export type Vars = Record<string, string | number>;

/** Translate one Czech source string, filling `{name}` placeholders from `vars`. */
export function translate(lang: Lang, text: string, vars?: Vars): string {
  let out = DICTIONARIES[lang]?.[text];
  if (out === undefined) {
    const pattern = PATTERNS[lang].find(([re]) => re.test(text));
    out = pattern ? text.replace(pattern[0], pattern[1]) : text;
  }
  if (!vars) return out;
  return out.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in vars ? String(vars[key]) : whole,
  );
}

export type T = (text: string, vars?: Vars) => string;

/** The language picked in the header toggle (root loader reads its cookie). */
export function useLang(): Lang {
  const root = useRouteLoaderData("root") as { lang?: Lang } | undefined;
  return root?.lang ?? "cs";
}

/** `t("Czech text", { vars })` in the current language. */
export function useT(): T {
  const lang = useLang();
  return (text, vars) => translate(lang, text, vars);
}
