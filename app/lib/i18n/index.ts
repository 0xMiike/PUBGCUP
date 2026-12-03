/**
 * UI text helper. The app is Czech-only; `t` just fills `{name}` placeholders
 * so the call sites stay readable.
 */
export type Vars = Record<string, string | number>;

export type T = (text: string, vars?: Vars) => string;

/** Fill `{name}` placeholders in `text` from `vars`. */
export function format(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in vars ? String(vars[key]) : whole,
  );
}

/** `t("Czech text", { vars })`. */
export function useT(): T {
  return format;
}
