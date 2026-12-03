/**
 * Match scoring — no server, DB or network imports.
 *
 * Placement/kill points for the solo rounds and the team finals. The skill
 * rating and the team draft live in `skill.ts`.
 */

export const PUBG_MAPS = [
  "Erangel",
  "Miramar",
  "Taego",
  "Sanhok",
  "Vikendi",
  "Rondo",
  "Deston",
  "Karakin",
  "Paramo",
  "Haven",
] as const;

/**
 * Built small (2×2 or smaller), so the zone stays tight and fights start fast
 * with only ~12 players in a private lobby — the pool to vote from for group-
 * stage and solo-final rounds instead of the 8×8 maps sized for public 100-player games.
 */
export const SMALL_LOBBY_MAPS = ["Karakin", "Paramo", "Haven", "Sanhok"] as const;

/**
 * Sentinel `map` value for "not decided yet, e.g. by a lobby vote" — Radix's
 * `Select.Item` rejects an empty-string value, so the round-creation forms use
 * this instead and translate it back to a real `null` map before it reaches
 * the store.
 */
export const UNDECIDED_MAP = "tbd";

// -------------------------------------------------------------- the finals

export type Perspective = "fpp" | "tpp";

export const PERSPECTIVES = ["fpp", "tpp"] as const satisfies readonly Perspective[];

export function perspectiveLabel(perspective: Perspective): string {
  return perspective.toUpperCase();
}

/**
 * The finals are a fixed 5-round schedule, not an admin adding rounds freely:
 * two trio rounds, two duo rounds, then an all-play solo decider. Team size is
 * baked in; the perspective (FPP/TPP) is voted by the lobby in every round,
 * together with the map.
 */
export const FINALS_SCHEDULE: ReadonlyArray<{
  roundNo: number;
  teamSize: number | null;
  perspective: Perspective | null;
}> = [
  { roundNo: 1, teamSize: 3, perspective: null },
  { roundNo: 2, teamSize: 3, perspective: null },
  { roundNo: 3, teamSize: 2, perspective: null },
  { roundNo: 4, teamSize: 2, perspective: null },
  { roundNo: 5, teamSize: null, perspective: null },
];

export function finalsRoundLabel(teamSize: number | null, perspective: Perspective | null): string {
  const size =
    teamSize === null ? "Sólo" : teamSize === 3 ? "Trio" : teamSize === 2 ? "Duo" : `Po ${teamSize}`;
  return perspective ? `${size} · ${perspectiveLabel(perspective)}` : size;
}

/**
 * Trio needs a real field to be worth drafting — below 11 players, the
 * schedule's two nominal trio rounds play as duo instead, same as rounds 3-4.
 * At 11 exactly there's just enough for three trios and a leftover pair (see
 * `buildTeams`, which stacks that pair as the two strongest players rather
 * than drafting it normally — a duo of ringers challenging full trios).
 */
const MIN_PLAYERS_FOR_TRIO = 11;

export function suggestedTeamSize(playerCount: number): 2 | 3 {
  return playerCount >= MIN_PLAYERS_FOR_TRIO ? 3 : 2;
}

/**
 * The next unplayed team round in the schedule — its round number and the
 * team size it needs, so the admin is never asked to pick one: trio for
 * rounds 1-2 (downgraded to duo below 11 players), duo for 3-4, and null
 * once those are all played (round 5 is solo, nothing left to draft).
 */
export function nextTeamRound(
  playedRoundNos: ReadonlySet<number>,
  playerCount: number,
): { roundNo: number; teamSize: number } | null {
  for (const round of FINALS_SCHEDULE) {
    if (round.teamSize !== null && !playedRoundNos.has(round.roundNo)) {
      const teamSize = round.teamSize === 3 ? suggestedTeamSize(playerCount) : round.teamSize;
      return { roundNo: round.roundNo, teamSize };
    }
  }
  return null;
}

export function nextTeamSize(
  playedRoundNos: ReadonlySet<number>,
  playerCount: number,
): number | null {
  return nextTeamRound(playedRoundNos, playerCount)?.teamSize ?? null;
}

/**
 * Placement points. Tuned for a LAN-sized field (10-20) rather than a 100-player
 * public lobby: the curve is shallower so kills stay meaningful.
 */
export const DEFAULT_SOLO_PLACEMENT = [10, 8, 6, 5, 4, 3, 2, 1];
export const DEFAULT_FINALS_PLACEMENT = [10, 6, 5, 4, 3, 2, 1, 1];
export const DEFAULT_KILL_POINTS = 1;

export type ScoringConfig = {
  placement: number[];
  killPoints: number;
};

export function placementPoints(curve: number[], placement: number): number {
  if (!Number.isFinite(placement) || placement < 1) return 0;
  return curve[placement - 1] ?? 0;
}

export type ResultRow = {
  roundId: string;
  /** player id in the solo stage, team id in the finals stage */
  entityId: string;
  placement: number;
  kills: number;
};

export type StandingRow = {
  entityId: string;
  points: number;
  placementPoints: number;
  killPoints: number;
  kills: number;
  roundsPlayed: number;
  bestPlacement: number | null;
};

/** Cumulative standings across every round of one stage. Deterministic ordering. */
export function standings(results: ResultRow[], scoring: ScoringConfig): StandingRow[] {
  const byEntity = new Map<string, StandingRow>();

  for (const r of results) {
    let row = byEntity.get(r.entityId);
    if (!row) {
      row = {
        entityId: r.entityId,
        points: 0,
        placementPoints: 0,
        killPoints: 0,
        kills: 0,
        roundsPlayed: 0,
        bestPlacement: null,
      };
      byEntity.set(r.entityId, row);
    }
    const place = placementPoints(scoring.placement, r.placement);
    const frags = r.kills * scoring.killPoints;
    row.placementPoints += place;
    row.killPoints += frags;
    row.points += place + frags;
    row.kills += r.kills;
    row.roundsPlayed += 1;
    row.bestPlacement =
      row.bestPlacement === null ? r.placement : Math.min(row.bestPlacement, r.placement);
  }

  return [...byEntity.values()].sort(
    (a, b) =>
      b.points - a.points ||
      b.kills - a.kills ||
      (a.bestPlacement ?? 99) - (b.bestPlacement ?? 99) ||
      a.entityId.localeCompare(b.entityId),
  );
}
