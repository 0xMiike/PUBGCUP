type ClassValue = string | number | boolean | null | undefined;

/** Plain class-name joiner — no Tailwind classes left to deduplicate/merge. */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(" ");
}
