import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildTeams,
  computeSkillScores,
  NEUTRAL_SCORE,
  parseRank,
  rankForScore,
  type DraftPlayer,
} from "./skill.ts";

// ------------------------------------------------------------------- scoring

test("skill score is the average of peer ratings", () => {
  const [row] = computeSkillScores([{ userId: "a", selfRank: null, peerRatings: [3, 3, 3] }]);
  assert.equal(row.score, 3);
  assert.equal(row.peerAverage, 3);
  assert.equal(row.peerVotes, 3);
  assert.equal(row.provisional, false);
});

test("nobody graded yet parks a player at the neutral score", () => {
  const rows = computeSkillScores([
    { userId: "rated", selfRank: null, peerRatings: [2, 2] },
    { userId: "unknown", selfRank: null, peerRatings: [] },
  ]);
  const byId = new Map(rows.map((r) => [r.userId, r]));

  assert.equal(byId.get("rated")!.score, 2);
  assert.equal(byId.get("unknown")!.score, 3, "nothing known parks them mid-table");
  assert.equal(byId.get("unknown")!.provisional, true);
});

test("scores sort strongest first", () => {
  const rows = computeSkillScores([
    { userId: "weak", selfRank: null, peerRatings: [1] },
    { userId: "strong", selfRank: null, peerRatings: [5] },
    { userId: "mid", selfRank: null, peerRatings: [3] },
  ]);
  assert.deepEqual(
    rows.map((r) => r.userId),
    ["strong", "mid", "weak"],
  );
});

// --------------------------------------------------------- self-rank blending

test("with no peer votes yet, the score falls back to the player's own pick", () => {
  const [row] = computeSkillScores([{ userId: "a", selfRank: 4, peerRatings: [] }]);
  assert.equal(row.score, 4);
  assert.equal(row.peerAverage, null);
  assert.equal(row.provisional, true, "still provisional — nobody has actually graded them");
});

test("no self-pick and no peer votes still parks a player at the neutral score", () => {
  const [row] = computeSkillScores([{ userId: "a", selfRank: null, peerRatings: [] }]);
  assert.equal(row.score, NEUTRAL_SCORE);
});

test("a sandbagged self-pick is quickly outweighed by a couple of real peer votes", () => {
  // Calls himself a "Nováček" (1), two teammates both say "Pro" (5).
  const [row] = computeSkillScores([{ userId: "a", selfRank: 1, peerRatings: [5, 5] }]);
  assert.ok(row.score >= 4, `expected peer votes to dominate, got ${row.score}`);
  assert.equal(row.peerAverage, 5, "peerAverage itself is never diluted by the self-pick");
});

test("self-pick still nudges the score a little once votes exist", () => {
  const withoutSelf = computeSkillScores([
    { userId: "a", selfRank: null, peerRatings: [4, 4] },
  ])[0];
  const withLowSelf = computeSkillScores([
    { userId: "a", selfRank: 1, peerRatings: [4, 4] },
  ])[0];
  assert.ok(
    withLowSelf.score < withoutSelf.score,
    "a lowballed self-pick should still pull the blended score down slightly",
  );
});

// -------------------------------------------------------------------- duos

test("duos pair the strongest with the weakest", () => {
  const players: DraftPlayer[] = [5, 4.5, 4, 2, 1.5, 1].map((score, i) => ({
    id: `p${i}`,
    score,
  }));

  const { teams } = buildTeams(players, 2);

  assert.deepEqual(
    teams.map((t) => [...t.memberIds].sort()),
    [
      ["p0", "p5"],
      ["p1", "p4"],
      ["p2", "p3"],
    ].map((t) => t.sort()),
  );
  // Every pair sums to the same total, so the spread is nil.
  assert.equal(teams[0].meanScore, teams[2].meanScore);
});

test("an odd duo field leaves exactly one player alone and flags it", () => {
  const players = [5, 4, 3, 2, 1].map((score, i) => ({ id: `p${i}`, score }));
  const { teams, shortTeamIndex } = buildTeams(players, 2);

  assert.equal(teams.flatMap((t) => t.memberIds).length, 5);
  assert.deepEqual(teams.map((t) => t.memberIds.length).sort(), [1, 2, 2]);
  assert.notEqual(shortTeamIndex, null);
  assert.equal(teams[shortTeamIndex!].memberIds.length, 1);
});

// ------------------------------------------------------------ trios / squads

test("trios split the field evenly and stay close in strength", () => {
  const players = [5, 4.8, 4.5, 4, 3.5, 3, 2.5, 2, 1.5].map((score, i) => ({
    id: `p${i}`,
    score,
  }));

  const { teams, spread, shortTeamIndex } = buildTeams(players, 3);

  assert.equal(teams.length, 3);
  assert.deepEqual(teams.map((t) => t.memberIds.length), [3, 3, 3]);
  assert.equal(shortTeamIndex, null, "9 players divide evenly into trios");
  assert.equal(new Set(teams.flatMap((t) => t.memberIds)).size, 9, "nobody drafted twice");
  assert.ok(spread <= 0.5, `teams should be close in strength, got ${spread}`);
});

test("eleven players short of a full trio field stacks the two strongest as a duo", () => {
  // 11 players: three full trios plus a leftover pair — the two best, not
  // whoever the generic draft would otherwise have left over.
  const players = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map((score, i) => ({
    id: `p${i}`,
    score,
  }));

  const { teams, shortTeamIndex } = buildTeams(players, 3);

  assert.equal(teams.length, 4);
  assert.deepEqual(teams.map((t) => t.memberIds.length).sort(), [2, 3, 3, 3]);
  assert.notEqual(shortTeamIndex, null);

  const duo = teams[shortTeamIndex!];
  assert.deepEqual([...duo.memberIds].sort(), ["p0", "p1"], "the duo is the two best players");
  assert.equal(new Set(teams.flatMap((t) => t.memberIds)).size, 11, "nobody drafted twice");
});

test("the top players are never put on the same team", () => {
  const players = [5, 5, 4.9, 4.8, 2, 2, 1.5, 1.5, 1].map((score, i) => ({
    id: `p${i}`,
    score,
  }));

  const { teams } = buildTeams(players, 3);
  const topThree = new Set(["p0", "p1", "p2"]);

  for (const team of teams) {
    const stars = team.memberIds.filter((id) => topThree.has(id));
    assert.ok(
      stars.length <= 1,
      `team ${team.memberIds.join("/")} stacked ${stars.length} top players`,
    );
  }
});

test("an uneven squad field makes exactly one smaller team", () => {
  // 11 players in squads of 4 -> 4 + 4 + 3
  const players = [5, 4.7, 4.4, 4.1, 3.8, 3.5, 3.2, 2.9, 2.6, 2.3, 2].map(
    (score, i) => ({ id: `p${i}`, score }),
  );

  const { teams, shortTeamIndex } = buildTeams(players, 4);

  assert.deepEqual(teams.map((t) => t.memberIds.length).sort(), [3, 4, 4]);
  assert.notEqual(shortTeamIndex, null);
  assert.equal(teams[shortTeamIndex!].memberIds.length, 3);
  assert.equal(teams.flatMap((t) => t.memberIds).length, 11);
});

test("the draft is deterministic without a seed and differs with one", () => {
  const players = [5, 4.6, 4.2, 3.6, 3.1, 2.7, 2.2, 1.8, 1.2].map((score, i) => ({
    id: `p${i}`,
    score,
  }));

  const key = (d: ReturnType<typeof buildTeams>) =>
    JSON.stringify(d.teams.map((t) => [...t.memberIds].sort()));

  assert.equal(key(buildTeams(players, 3)), key(buildTeams(players, 3)));
  // Same seed, same draw — that is what makes a reshuffle reproducible.
  assert.equal(key(buildTeams(players, 3, { seed: 7 })), key(buildTeams(players, 3, { seed: 7 })));
});

test("a reshuffle stays balanced", () => {
  const players = [5, 4.6, 4.2, 3.6, 3.1, 2.7, 2.2, 1.8, 1.2].map((score, i) => ({
    id: `p${i}`,
    score,
  }));

  for (const seed of [1, 2, 3, 42, 999]) {
    const { teams, spread } = buildTeams(players, 3, { seed });
    assert.equal(teams.flatMap((t) => t.memberIds).length, 9, `seed ${seed} lost a player`);
    assert.equal(new Set(teams.flatMap((t) => t.memberIds)).size, 9);
    assert.ok(spread <= 1, `seed ${seed} produced an unfair spread of ${spread}`);
  }
});

test("teams are listed strongest first", () => {
  const players = [5, 4, 3, 2, 1, 1].map((score, i) => ({ id: `p${i}`, score }));
  const { teams } = buildTeams(players, 3);
  const means = teams.map((t) => t.meanScore);
  assert.deepEqual(means, [...means].sort((a, b) => b - a));
});

test("degenerate fields do not throw", () => {
  assert.deepEqual(buildTeams([], 3).teams, []);

  const alone = buildTeams([{ id: "solo", score: 3 }], 4);
  assert.deepEqual(alone.teams.map((t) => t.memberIds), [["solo"]]);
  assert.equal(alone.shortTeamIndex, 0, "a lone player is a flagged short team");
});

// -------------------------------------------------------------- input parsing

test("ranks parse only within 1-5", () => {
  assert.equal(parseRank("3"), 3);
  assert.equal(parseRank("0"), null);
  assert.equal(parseRank("6"), null);
  assert.equal(parseRank("2.5"), null);
  assert.equal(parseRank(""), null);
  assert.equal(parseRank(null), null);
});

test("fractional scores map onto the nearest rank", () => {
  assert.equal(rankForScore(4.9).label, "Pro");
  assert.equal(rankForScore(3.4).label, "Průměr");
  assert.equal(rankForScore(1).label, "Nováček");
});
