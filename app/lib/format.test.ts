import assert from "node:assert/strict";
import { test } from "node:test";

import { formatAgo, plural, sanitizeDisplayName, withCount } from "./format.ts";

test("strips the invisible characters found in a real Steam persona name", () => {
  // U+E0073 tag characters plus U+2067 (right-to-left isolate), exactly as the
  // Steam Web API returned them for a real account.
  const raw = "\u{E0073}⁧⁧ \u{E0073}mike";
  assert.equal(sanitizeDisplayName(raw, "Hráč 9091"), "mike");
});

test("bidi overrides cannot reorder the text around a name", () => {
  // U+202E (RLO) would visually reverse everything after it if left in.
  assert.equal(sanitizeDisplayName("ab‮cd", "x"), "abcd");
  assert.equal(sanitizeDisplayName("‭admin", "x"), "admin");
});

test("falls back when nothing printable survives", () => {
  assert.equal(sanitizeDisplayName("​​", "Hráč 1234"), "Hráč 1234");
  assert.equal(sanitizeDisplayName("   ", "Hráč 1234"), "Hráč 1234");
});

test("ordinary names, diacritics and emoji are left alone", () => {
  assert.equal(sanitizeDisplayName("KrabiceSvetla", "x"), "KrabiceSvetla");
  assert.equal(sanitizeDisplayName("Čenda_99", "x"), "Čenda_99");
  assert.equal(sanitizeDisplayName("pan Buk", "x"), "pan Buk");
});

test("collapses runs of whitespace and caps the length", () => {
  assert.equal(sanitizeDisplayName("a   b", "x"), "a b");
  assert.equal(sanitizeDisplayName("a".repeat(40), "x").length, 24);
});

test("czech plural picks one / few / many", () => {
  assert.equal(withCount(1, "hráč", "hráči", "hráčů"), "1 hráč");
  assert.equal(withCount(3, "hráč", "hráči", "hráčů"), "3 hráči");
  assert.equal(withCount(5, "hráč", "hráči", "hráčů"), "5 hráčů");
  // Zero takes the genitive plural, like 5+ — not the singular.
  assert.equal(withCount(0, "hráč", "hráči", "hráčů"), "0 hráčů");
  assert.equal(plural(22, "a", "b", "c"), "c");
});

test("relative time uses the instrumental case", () => {
  const ago = (min: number) => formatAgo(new Date(Date.now() - min * 60_000).toISOString());
  assert.equal(formatAgo(null), "nikdy");
  assert.equal(ago(0), "právě teď");
  assert.equal(ago(1), "před 1 minutou");
  assert.equal(ago(3), "před 3 minutami");
  assert.equal(ago(10), "před 10 minutami");
  assert.equal(ago(60), "před 1 hodinou");
  assert.equal(ago(60 * 25), "před 1 dnem");
});
