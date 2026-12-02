import assert from "node:assert/strict";
import { test } from "node:test";

import { leadingChoice, tallyVotes } from "./voting.ts";

test("tally counts each choice and sorts by count descending", () => {
  const tally = tallyVotes(["Erangel", "Sanhok", "Erangel", "Karakin"]);
  assert.deepEqual(tally, [
    { choice: "Erangel", count: 2 },
    { choice: "Karakin", count: 1 },
    { choice: "Sanhok", count: 1 },
  ]);
});

test("ties break alphabetically so the result is deterministic", () => {
  const tally = tallyVotes(["3", "2"]);
  assert.equal(leadingChoice(tally), "2");
});

test("no votes means no leader", () => {
  assert.equal(leadingChoice(tallyVotes([])), null);
});
