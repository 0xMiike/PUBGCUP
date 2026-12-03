import type { RankValue } from "../skill";
import type { Perspective } from "../tournament";

export type AppUser = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  pubgName: string | null;
  /**
   * How the player rated their own skill during onboarding, 1-5 same scale as
   * peer ratings. A weak prior only — see `computeSkillScores` — so a couple
   * of real peer votes quickly outweigh it either way.
   */
  selfRank: RankValue | null;
  /** Set the first time onboarding is completed; null means still to do. */
  onboardedAt: string | null;
  isAdmin: boolean;
  createdAt: string;
};

export type NewUser = {
  displayName: string;
  avatarUrl?: string | null;
  isAdmin?: boolean;
};

export type UserPatch = Partial<Omit<AppUser, "id" | "createdAt">>;

/** Thrown by `Store.createUser` when the chosen display name is already taken. */
export class UsernameTakenError extends Error {
  constructor(public readonly displayName: string) {
    super(`Username already taken: ${displayName}`);
    this.name = "UsernameTakenError";
  }
}

export const PHASES = [
  "registration",
  "solo",
  "ranking",
  "teams",
  "finals",
  "complete",
] as const;

export type Phase = (typeof PHASES)[number];

export type TournamentSettings = {
  placementSolo?: number[];
  placementFinals?: number[];
  killPoints?: number;
  /** Teams are editable (reshuffle, manual swap) until the admin confirms them. */
  teamsConfirmed?: boolean;
  /**
   * Finals round number (see `FINALS_SCHEDULE`) that the live `teams` rows
   * were drafted for. Compared against whichever team round is next to spot
   * a stale draft — not by diffing team membership against past results,
   * which could spuriously flag a brand-new draft as "already used" if it
   * happens to land on the same fairest grouping as a previous round (e.g.
   * two duo rounds back-to-back with nothing moving the field's order).
   */
  teamsDraftedForRound?: number;
};

export type Tournament = {
  id: string;
  name: string;
  phase: Phase;
  squadSize: number;
  maxPlayers: number;
  settings: TournamentSettings;
  createdBy: string | null;
  createdAt: string;
};

export type Registration = {
  tournamentId: string;
  userId: string;
  joinedAt: string;
};

export type PeerRating = {
  tournamentId: string;
  raterId: string;
  rateeId: string;
  /** 1-5, same scale as the self-assessment. */
  score: RankValue;
  updatedAt: string;
};

export type Stage = "solo" | "finals";

export type Round = {
  id: string;
  tournamentId: string;
  stage: Stage;
  roundNo: number;
  map: string | null;
  /**
   * Team size (2/3/4) for this one round, or null for a solo round — fixed by
   * the finals schedule (see `FINALS_SCHEDULE`) rather than voted.
   */
  teamSize: number | null;
  /**
   * FPP/TPP for this round. Fixed by the schedule for every finals round
   * except the solo decider, which starts null and is decided by a lobby vote
   * like its map.
   */
  perspective: Perspective | null;
  createdAt: string;
};

/** What a round's lobby can vote on. Team size is never voted — it is fixed by the finals schedule. */
export type VoteCategory = "map" | "perspective";

export type RoundVote = {
  roundId: string;
  userId: string;
  category: VoteCategory;
  /** The map name, or a `Perspective`. */
  choice: string;
  updatedAt: string;
};

export type SoloResult = {
  roundId: string;
  userId: string;
  placement: number;
  kills: number;
};

export type Team = {
  id: string;
  tournamentId: string;
  name: string;
  seed: number | null;
  memberIds: string[];
};

/**
 * One round's result for one team (rounds 1-4) or one player (the solo
 * decider). Team composition changes mid-tournament — a fresh draft for the
 * duo rounds overwrites the trio teams entirely — so `teamId` is an opaque id
 * only (a real team id for a team round, a player's own id for the solo
 * decider) and `memberIds` snapshots who the points actually belong to. The
 * standings table sums points per player from `memberIds`, never by rejoining
 * a (possibly long-gone) team.
 */
export type FinalsResult = {
  roundId: string;
  teamId: string;
  memberIds: string[];
  placement: number;
  kills: number;
};

export type Pairing = {
  code: string;
  userId: string;
  expiresAt: string;
};

/**
 * Everything the app needs from persistence. Implemented twice: against Supabase
 * (`supabase.server.ts`) and in memory (`memory.server.ts`) so the app runs with
 * seeded demo data before a Supabase project exists.
 */
export interface Store {
  readonly kind: "supabase" | "memory";

  getUser(id: string): Promise<AppUser | null>;
  listUsers(): Promise<AppUser[]>;
  /** Throws `UsernameTakenError` when another account already has this name (case-insensitive). */
  createUser(input: NewUser): Promise<AppUser>;
  updateUser(id: string, patch: UserPatch): Promise<AppUser>;

  createPairing(userId: string, ttlMs: number): Promise<Pairing>;
  consumePairing(code: string): Promise<AppUser | null>;

  listTournaments(): Promise<Tournament[]>;
  getTournament(id: string): Promise<Tournament | null>;
  createTournament(input: {
    name: string;
    squadSize: number;
    maxPlayers: number;
    createdBy: string | null;
  }): Promise<Tournament>;
  updateTournament(
    id: string,
    patch: Partial<Pick<Tournament, "name" | "phase" | "squadSize" | "maxPlayers" | "settings">>,
  ): Promise<Tournament>;
  deleteTournament(id: string): Promise<void>;
  /**
   * Wipe the whole database — every tournament (and everything under it) and
   * every account except `keepUserId`, so the admin doing it stays signed in.
   */
  flushAll(keepUserId: string): Promise<void>;

  listRegistrations(tournamentId: string): Promise<Registration[]>;
  register(tournamentId: string, userId: string): Promise<void>;
  unregister(tournamentId: string, userId: string): Promise<void>;

  listRatings(tournamentId: string): Promise<PeerRating[]>;
  upsertRating(
    tournamentId: string,
    raterId: string,
    rateeId: string,
    score: RankValue,
  ): Promise<void>;

  listRounds(tournamentId: string): Promise<Round[]>;
  getRound(id: string): Promise<Round | null>;
  createRound(
    tournamentId: string,
    stage: Stage,
    map: string | null,
    /** Set by the finals schedule for a fixed-format round; omitted for a free solo round. */
    fixed?: { roundNo: number; teamSize: number | null; perspective: Perspective | null },
  ): Promise<Round>;
  updateRound(
    id: string,
    patch: Partial<Pick<Round, "map" | "teamSize" | "perspective">>,
  ): Promise<Round>;
  deleteRound(roundId: string): Promise<void>;

  listRoundVotes(roundId: string): Promise<RoundVote[]>;
  upsertRoundVote(
    roundId: string,
    userId: string,
    category: VoteCategory,
    choice: string,
  ): Promise<void>;

  listSoloResults(tournamentId: string): Promise<SoloResult[]>;
  upsertSoloResult(result: SoloResult): Promise<void>;

  listFinalsResults(tournamentId: string): Promise<FinalsResult[]>;
  upsertFinalsResult(result: FinalsResult): Promise<void>;

  listTeams(tournamentId: string): Promise<Team[]>;
  replaceTeams(
    tournamentId: string,
    teams: Array<{ name: string; memberIds: string[] }>,
  ): Promise<void>;
}
