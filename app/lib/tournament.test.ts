import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEFAULT_SOLO_PLACEMENT,
  nextTeamRound,
  nextTeamSize,
  performanceScores,
  placementPoints,
  standings,
  suggestedTeamSize,
} from "./tournament.ts";

const scoring = { placement: DEFAULT_SOLO_PLACEMENT, killPoints: 1 };

test("placement points fall off the end of the curve", () => {
  assert.equal(placementPoints(DEFAULT_SOLO_PLACEMENT, 1), 10);
  assert.equal(placementPoints(DEFAULT_SOLO_PLACEMENT, 8), 1);
  assert.equal(placementPoints(DEFAULT_SOLO_PLACEMENT, 9), 0);
  assert.equal(placementPoints(DEFAULT_SOLO_PLACEMENT, 0), 0);
});

test("standings accumulate across rounds and break ties on kills", () => {
  const rows = standings(
    [
      { roundId: "r1", entityId: "a", placement: 1, kills: 2 }, // 10 + 2 = 12
      { roundId: "r2", entityId: "a", placement: 5, kills: 1 }, //  4 + 1 =  5  -> 17
      { roundId: "r1", entityId: "b", placement: 2, kills: 7 }, //  8 + 7 = 15
      { roundId: "r2", entityId: "b", placement: 8, kills: 1 }, //  1 + 1 =  2  -> 17
      { roundId: "r1", entityId: "c", placement: 3, kills: 0 }, //  6
    ],
    scoring,
  );

  assert.deepEqual(
    rows.map((r) => [r.entityId, r.points]),
    [
      ["b", 17],
      ["a", 17],
      ["c", 6],
    ],
    "b ties a on points but wins on total kills",
  );
  assert.equal(rows[1].roundsPlayed, 2);
  assert.equal(rows[1].bestPlacement, 1);
});

// --------------------------------------------------------- finals schedule

test("trio only kicks in once there are enough players", () => {
  assert.equal(suggestedTeamSize(9), 2);
  assert.equal(suggestedTeamSize(10), 2);
  assert.equal(suggestedTeamSize(11), 3);
  assert.equal(suggestedTeamSize(12), 3);
  assert.equal(suggestedTeamSize(20), 3);
});

test("the schedule starts at trio before anything is played, with a big enough field", () => {
  assert.equal(nextTeamSize(new Set(), 12), 3);
});

test("a small field never drafts trio — rounds 1-2 play as duo instead", () => {
  assert.equal(nextTeamSize(new Set(), 9), 2);
  assert.equal(nextTeamSize(new Set([1]), 9), 2);
});

test("round 2 still needs trio — same format as round 1", () => {
  assert.equal(nextTeamSize(new Set([1]), 12), 3);
});

test("finishing both trio rounds moves the schedule to duo", () => {
  assert.equal(nextTeamSize(new Set([1, 2]), 12), 2);
});

test("duo rounds in progress still report duo", () => {
  assert.equal(nextTeamSize(new Set([1, 2, 3]), 12), 2);
});

test("all four team rounds done means nothing left to draft — round 5 is solo", () => {
  assert.equal(nextTeamSize(new Set([1, 2, 3, 4]), 12), null);
  assert.equal(
    nextTeamSize(new Set([1, 2, 3, 4, 5]), 12),
    null,
    "round 5 has no team size to begin with",
  );
});

// ------------------------------------------------------ unique teams per map

test("nextTeamRound reports both the round number and its team size", () => {
  assert.deepEqual(nextTeamRound(new Set(), 12), { roundNo: 1, teamSize: 3 });
  assert.deepEqual(nextTeamRound(new Set([1, 2]), 12), { roundNo: 3, teamSize: 2 });
});

test("nextTeamRound downgrades trio to duo below the minimum field, same as nextTeamSize", () => {
  assert.deepEqual(nextTeamRound(new Set(), 9), { roundNo: 1, teamSize: 2 });
});

test("nextTeamRound is null once all four team rounds are done", () => {
  assert.equal(nextTeamRound(new Set([1, 2, 3, 4]), 12), null);
});

test("consecutive rounds of the same team size still get distinct round numbers", () => {
  // Rounds 3 and 4 are both duo — this is exactly the case that used to trip
  // up the old "is this grouping already used" check: nothing about the
  // *team size* changes between them, only which round number is next.
  const round3 = nextTeamRound(new Set([1, 2]), 12);
  const round4 = nextTeamRound(new Set([1, 2, 3]), 12);
  assert.equal(round3?.teamSize, round4?.teamSize);
  assert.notEqual(round3?.roundNo, round4?.roundNo);
});

// -------------------------------------------------- performance-adjusted draft score

test("a player who hasn't played anything yet keeps their plain skill score", () => {
  const scores = performanceScores([
    { userId: "a", skillScore: 4, points: 20, roundsPlayed: 2 },
    { userId: "b", skillScore: 2.5, points: 0, roundsPlayed: 0 },
  ]);
  assert.equal(scores.get("b"), 2.5);
});

test("strong early performance pulls a player's draft score up over their pre-tournament rating", () => {
  const scores = performanceScores([
    // b was rated weaker than a, but has crushed every round played so far.
    { userId: "a", skillScore: 4, points: 5, roundsPlayed: 2 },
    { userId: "b", skillScore: 2, points: 20, roundsPlayed: 2 },
  ]);
  assert.ok(scores.get("b")! > scores.get("a")!, "b's hot form should outrank a's rating");
  assert.ok(scores.get("b")! > 2, "b's score should have moved up from their flat rating");
});

test("a single round barely moves the score — the skill prior still dominates", () => {
  const scores = performanceScores([
    { userId: "a", skillScore: 3, points: 10, roundsPlayed: 1 },
    { userId: "b", skillScore: 3, points: 0, roundsPlayed: 1 },
  ]);
  assert.ok(Math.abs(scores.get("a")! - 3) < 1, "one round shouldn't swing the score much");
});

test("an even field with no spread in results doesn't produce a NaN score", () => {
  const scores = performanceScores([
    { userId: "a", skillScore: 3, points: 10, roundsPlayed: 2 },
    { userId: "b", skillScore: 3, points: 10, roundsPlayed: 2 },
  ]);
  assert.equal(scores.get("a"), 3);
  assert.equal(scores.get("b"), 3);
});
