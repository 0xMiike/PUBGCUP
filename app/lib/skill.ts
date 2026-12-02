/**
 * Skill model — no server, DB or network imports.
 *
 * One 1-5 scale is used everywhere: every other player grades you on the same
 * five steps, and the average becomes the skill score that drives the team
 * draft.
 */

// ----------------------------------------------------------------- the scale

export const RANKS = [
  { value: 1, label: "Nováček", blurb: "Teprve se učím mapy a ovládání." },
  { value: 2, label: "Začátečník", blurb: "Něco nahráno, ale přestřelky prohrávám." },
  { value: 3, label: "Průměr", blurb: "Občas vyhraju souboj, občas prohraju." },
  { value: 4, label: "Zkušený", blurb: "Vím, co dělám, a tahám tým." },
  { value: 5, label: "Pro", blurb: "Nosím celou lobby. Mířím jako robot." },
] as const;

export type RankValue = (typeof RANKS)[number]["value"];

const RANK_BY_VALUE = new Map<number, (typeof RANKS)[number]>(
  RANKS.map((r) => [r.value, r]),
);

export function isRankValue(value: unknown): value is RankValue {
  return typeof value === "number" && RANK_BY_VALUE.has(value);
}

/**
 * Parse a form field into a rank, or null when it is blank or out of range.
 * Takes `unknown` so this module stays free of DOM types and testable in Node.
 */
export function parseRank(raw: unknown): RankValue | null {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const value = Number(raw);
  return isRankValue(value) ? value : null;
}

export function rank(value: number) {
  return RANK_BY_VALUE.get(value);
}

/** Nearest rank for a fractional skill score, so 4.2 still reads as "Zkušený". */
export function rankForScore(score: number): (typeof RANKS)[number] {
  return RANKS.reduce((best, r) =>
    Math.abs(r.value - score) < Math.abs(best.value - score) ? r : best,
  );
}

// -------------------------------------------------------------- skill scores

/** Where a player sits before anyone has graded them. */
export const NEUTRAL_SCORE = 3;

export type SkillInput = {
  userId: string;
  /** How the player rated themselves during onboarding, or null if never asked/answered. */
  selfRank: number | null;
  /** 1-5 grades received from other players */
  peerRatings: number[];
};

export type SkillRow = {
  userId: string;
  /** 1-5, one decimal */
  score: number;
  peerAverage: number | null;
  peerVotes: number;
  /** true when nobody has graded this player yet and the score rests on their self-rank (or NEUTRAL_SCORE) alone */
  provisional: boolean;
};

const round1 = (value: number) => Math.round(value * 10) / 10;

/**
 * A self-rank counts for about half a peer vote — enough to give a brand-new
 * player a starting score better than a flat guess, but light enough that one
 * or two real votes already outweigh it. A sandbagger who calls themself a
 * "noob" gets corrected the moment real teammates disagree.
 */
const SELF_RANK_WEIGHT = 0.5;

/**
 * Blend a player's self-assessment with the grades their peers gave them.
 * Peer votes dominate as soon as there are any; a player nobody has graded
 * yet falls back to their own pick, or NEUTRAL_SCORE if they never picked one.
 */
export function computeSkillScores(inputs: SkillInput[]): SkillRow[] {
  return inputs
    .map((input): SkillRow => {
      const votes = input.peerRatings.filter((v) => Number.isFinite(v));
      const peerAverage =
        votes.length > 0 ? votes.reduce((a, b) => a + b, 0) / votes.length : null;

      const selfWeight = input.selfRank === null ? 0 : SELF_RANK_WEIGHT;
      const totalWeight = selfWeight + votes.length;
      const blended =
        totalWeight > 0
          ? ((input.selfRank ?? 0) * selfWeight + votes.reduce((a, b) => a + b, 0)) /
            totalWeight
          : NEUTRAL_SCORE;

      return {
        userId: input.userId,
        score: round1(blended),
        peerAverage: peerAverage === null ? null : round1(peerAverage),
        peerVotes: votes.length,
        provisional: peerAverage === null,
      };
    })
    .sort((a, b) => b.score - a.score || a.userId.localeCompare(b.userId));
}

// -------------------------------------------------------------- team balance

export type DraftPlayer = { id: string; score: number };

export type DraftTeam = {
  memberIds: string[];
  /** average skill score of the team, one decimal */
  meanScore: number;
};

export type Draft = {
  teams: DraftTeam[];
  teamSize: number;
  /** gap between the strongest and weakest team average; lower is fairer */
  spread: number;
  /** index of the team that could not be filled, or null when it divides evenly */
  shortTeamIndex: number | null;
};

export function defaultTeamName(index: number): string {
  return `Tým ${String.fromCharCode(65 + index)}`;
}

/** Deterministic PRNG, so a given seed always redraws the same teams. */
function lcg(seed: number) {
  let state = (Math.floor(Math.abs(seed)) % 2147483647) + 1;
  return () => {
    state = (state * 48271) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function mean(team: readonly string[], scoreOf: Map<string, number>): number {
  if (team.length === 0) return 0;
  return team.reduce((sum, id) => sum + (scoreOf.get(id) ?? 0), 0) / team.length;
}

function spreadOf(teams: string[][], scoreOf: Map<string, number>): number {
  const means = teams.filter((t) => t.length > 0).map((t) => mean(t, scoreOf));
  if (means.length < 2) return 0;
  return Math.max(...means) - Math.min(...means);
}

/**
 * Order players strongest first. Ties are broken by id so the draft is
 * reproducible; a seed shuffles within equal scores so "reshuffle" yields a
 * genuinely different — but equally fair — set of teams.
 */
function orderByScore(players: DraftPlayer[], rand: (() => number) | null): DraftPlayer[] {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  if (!rand) return sorted;

  const out: DraftPlayer[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j < sorted.length && sorted[j].score === sorted[i].score) j++;
    out.push(...shuffle(sorted.slice(i, j), rand));
    i = j;
  }
  return out;
}

/**
 * How many teams, and how big each one is.
 *
 * Teams are filled to `size` and whatever is left over becomes one smaller team
 * (the caller flags it to the admin) rather than shrinking every team by a
 * player — a LAN wants full squads plus one odd group, not four short ones.
 */
function capacities(playerCount: number, size: number): number[] {
  if (playerCount <= size) return [playerCount];
  const full = Math.floor(playerCount / size);
  const rest = playerCount % size;
  return rest === 0
    ? Array.from({ length: full }, () => size)
    : [...Array.from({ length: full }, () => size), rest];
}

/** Pair strongest with weakest, 2nd strongest with 2nd weakest, and so on. */
function pairOutsideIn(ordered: DraftPlayer[]): string[][] {
  const teams: string[][] = [];
  let lo = 0;
  let hi = ordered.length - 1;
  while (lo < hi) {
    teams.push([ordered[lo].id, ordered[hi].id]);
    lo++;
    hi--;
  }
  // Odd field: the middle player is left over and gets a team of their own.
  if (lo === hi) teams.push([ordered[lo].id]);
  return teams;
}

/**
 * Snake draft: team 1..N pick in the first round, N..1 in the second, and so on,
 * skipping any team that is already full.
 */
function snakeDraft(ordered: DraftPlayer[], sizes: number[], reversed: boolean): string[][] {
  const teams: string[][] = sizes.map(() => []);
  let index = 0;
  let round = 0;

  while (index < ordered.length) {
    const forward = reversed ? round % 2 === 1 : round % 2 === 0;
    const order = forward
      ? sizes.map((_, i) => i)
      : sizes.map((_, i) => sizes.length - 1 - i);

    let placedThisRound = false;
    for (const team of order) {
      if (index >= ordered.length) break;
      if (teams[team].length >= sizes[team]) continue;
      teams[team].push(ordered[index++].id);
      placedThisRound = true;
    }
    // Defensive: capacities always sum to the field size, so this cannot spin.
    if (!placedThisRound) break;
    round++;
  }

  return teams;
}

/**
 * Pairwise-swap local search. Team sizes are fixed by the snake, so swapping
 * (rather than moving) players keeps them that way.
 *
 * `protectedIds` are the strongest players — one per team after the first draft
 * round. No swap may ever land two of them on the same team, which is what keeps
 * the top of the field from stacking up together.
 */
function balance(
  teams: string[][],
  scoreOf: Map<string, number>,
  protectedIds: Set<string>,
  rand: (() => number) | null,
): string[][] {
  const countProtected = (team: readonly string[]) =>
    team.reduce((n, id) => n + (protectedIds.has(id) ? 1 : 0), 0);

  for (let pass = 0; pass < 200; pass++) {
    const current = spreadOf(teams, scoreOf);
    let bestSpread = current;
    let candidates: Array<{ a: number; b: number; i: number; j: number }> = [];

    for (let a = 0; a < teams.length; a++) {
      for (let b = a + 1; b < teams.length; b++) {
        for (let i = 0; i < teams[a].length; i++) {
          for (let j = 0; j < teams[b].length; j++) {
            const swapped = teams.map((t) => [...t]);
            [swapped[a][i], swapped[b][j]] = [swapped[b][j], swapped[a][i]];
            if (countProtected(swapped[a]) > 1 || countProtected(swapped[b]) > 1) continue;

            const next = spreadOf(swapped, scoreOf);
            if (next < bestSpread - 1e-9) {
              bestSpread = next;
              candidates = [{ a, b, i, j }];
            } else if (candidates.length > 0 && Math.abs(next - bestSpread) < 1e-9) {
              // Equally good — collect them so a reshuffle can pick a different one.
              candidates.push({ a, b, i, j });
            }
          }
        }
      }
    }

    if (candidates.length === 0 || bestSpread >= current - 1e-9) break;
    const pick = rand ? candidates[Math.floor(rand() * candidates.length)] : candidates[0];
    [teams[pick.a][pick.i], teams[pick.b][pick.j]] = [
      teams[pick.b][pick.j],
      teams[pick.a][pick.i],
    ];
  }

  return teams;
}

/**
 * Build balanced teams from skill scores.
 *
 * Duos get the explicit strongest-with-weakest pairing; trios and squads are
 * snake-drafted and then improved by swaps until no swap narrows the gap
 * between the strongest and weakest team.
 *
 * Pass a `seed` to reshuffle: it perturbs the tie-breaks and the choice between
 * equally balanced swaps, so the admin gets a different — not a worse — draw.
 */
export function buildTeams(
  players: DraftPlayer[],
  teamSize: number,
  options: { seed?: number } = {},
): Draft {
  const size = Math.max(2, Math.min(4, Math.floor(teamSize)));
  if (players.length === 0) {
    return { teams: [], teamSize: size, spread: 0, shortTeamIndex: null };
  }

  const rand = options.seed === undefined ? null : lcg(options.seed);
  const scoreOf = new Map(players.map((p) => [p.id, p.score]));
  const ordered = orderByScore(players, rand);
  const sizes = capacities(ordered.length, size);

  let drafted: string[][];
  if (size === 2) {
    drafted = pairOutsideIn(ordered);
  } else if (size === 3 && ordered.length > size && ordered.length % size === 2) {
    // Two players short of a full field of trios — rather than draft an
    // arbitrary leftover pair, stack the two strongest as a duo of ringers
    // challenging full trios. The rest divides evenly, so they draft normally.
    const duo = ordered.slice(0, 2).map((p) => p.id);
    const rest = ordered.slice(2);
    const restSizes = capacities(rest.length, size);
    const protectedIds = new Set(rest.slice(0, restSizes.length).map((p) => p.id));
    const trios = balance(
      snakeDraft(rest, restSizes, rand ? rand() < 0.5 : false),
      scoreOf,
      protectedIds,
      rand,
    );
    drafted = [duo, ...trios];
  } else {
    const protectedIds = new Set(ordered.slice(0, sizes.length).map((p) => p.id));
    drafted = balance(
      snakeDraft(ordered, sizes, rand ? rand() < 0.5 : false),
      scoreOf,
      protectedIds,
      rand,
    );
  }

  // Strongest team first, so seeds read naturally. Full teams outrank the short
  // one at equal strength, keeping the odd group at the bottom of the list.
  drafted.sort(
    (x, y) => mean(y, scoreOf) - mean(x, scoreOf) || y.length - x.length,
  );

  const shortTeamIndex = drafted.findIndex((t) => t.length < size);

  return {
    teams: drafted.map((memberIds) => ({
      memberIds,
      meanScore: round1(mean(memberIds, scoreOf)),
    })),
    teamSize: size,
    spread: Math.round(spreadOf(drafted, scoreOf) * 100) / 100,
    shortTeamIndex: shortTeamIndex === -1 ? null : shortTeamIndex,
  };
}

export const TEAM_SIZES = [2, 3, 4] as const;

export const TEAM_SIZE_LABELS: Record<number, string> = {
  2: "Duo",
  3: "Trio",
  4: "Squad",
};

export function teamSizeLabel(size: number): string {
  return TEAM_SIZE_LABELS[size] ?? `Tým po ${size}`;
}
