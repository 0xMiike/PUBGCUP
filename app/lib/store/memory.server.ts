import type { RankValue } from "../skill";
import {
  UsernameTakenError,
  type AppUser,
  type FinalsResult,
  type NewUser,
  type Pairing,
  type PeerRating,
  type Registration,
  type Round,
  type RoundVote,
  type SoloResult,
  type Stage,
  type Store,
  type Team,
  type Tournament,
  type UserPatch,
  type VoteCategory,
} from "./types";

const PAIRING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I/O/0/1

type MemoryData = {
  users: AppUser[];
  pairings: Array<Pairing & { consumed: boolean }>;
  tournaments: Tournament[];
  registrations: Registration[];
  ratings: PeerRating[];
  rounds: Round[];
  roundVotes: RoundVote[];
  soloResults: SoloResult[];
  teams: Team[];
  finalsResults: FinalsResult[];
};

/** Deterministic PRNG so the seeded demo data is identical on every boot. */
function lcg(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/**
 * Demo roster: name, "true" skill used only to generate realistic peer ratings
 * below, and an optional self-pick. Cpt_Chicken sandbags as a "Nováček" so the
 * demo shows peer votes overriding a lowballed self-assessment.
 */
const SEED_PLAYERS: Array<{ name: string; skill: number; selfRank?: RankValue }> = [
  { name: "Cpt_Chicken", skill: 4.6, selfRank: 1 },
  { name: "PanBuk", skill: 4.2, selfRank: 4 },
  { name: "zrzkoo", skill: 4.0 },
  { name: "MiraMarty", skill: 3.8, selfRank: 3 },
  { name: "LootGoblin", skill: 3.4 },
  { name: "Sniper_Honza", skill: 3.3, selfRank: 4 },
  { name: "PingPong", skill: 3.0 },
  { name: "VikendiVlk", skill: 2.8, selfRank: 3 },
  { name: "DrEnergy", skill: 2.5 },
  { name: "flashbangFanda", skill: 2.2, selfRank: 2 },
  { name: "KrabiceSvetla", skill: 1.8 },
  { name: "SanhokSandra", skill: 1.5, selfRank: 2 },
];

function seedData(): MemoryData {
  const rand = lcg(20260419);
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();

  const users: AppUser[] = SEED_PLAYERS.map((p, i) => ({
    id: `seed-user-${i + 1}`,
    displayName: p.name,
    avatarUrl: null,
    pubgName: p.name,
    selfRank: p.selfRank ?? null,
    onboardedAt: iso(-86_000_000 + i * 1000),
    // None of the seed players are admins: with no password/Steam login there
    // is no way to sign in as a pre-existing account, so the usual "first
    // account to register" rule is left to pick the admin instead.
    isAdmin: false,
    createdAt: iso(-86_400_000 + i * 1000),
  }));

  const tournament: Tournament = {
    id: "seed-tournament",
    name: "LAN Night #1 (ukázková data)",
    phase: "ranking",
    squadSize: 3,
    maxPlayers: 20,
    settings: {},
    createdBy: null,
    createdAt: iso(-86_400_000),
  };

  const registrations: Registration[] = users.map((u, i) => ({
    tournamentId: tournament.id,
    userId: u.id,
    joinedAt: iso(-80_000_000 + i * 60_000),
  }));

  // Two finished solo rounds, so standings have something to chew on.
  const rounds: Round[] = [
    {
      id: "seed-round-1",
      tournamentId: tournament.id,
      stage: "solo",
      roundNo: 1,
      map: "Erangel",
      teamSize: null,
      perspective: null,
      createdAt: iso(-7_200_000),
    },
    {
      id: "seed-round-2",
      tournamentId: tournament.id,
      stage: "solo",
      roundNo: 2,
      map: "Miramar",
      teamSize: null,
      perspective: null,
      createdAt: iso(-3_600_000),
    },
  ];

  const soloResults: SoloResult[] = [];
  for (const round of rounds) {
    const order = [...users].sort(() => rand() - 0.5);
    order.forEach((u, index) => {
      soloResults.push({
        roundId: round.id,
        userId: u.id,
        placement: index + 1,
        // Better placements tend to come with more kills.
        kills: Math.max(0, Math.round((order.length - index) / 3 + rand() * 2 - 1)),
      });
    });
  }

  // Most of the field has rated everyone, so the progress bar is partway along.
  const ratings: PeerRating[] = [];
  users.forEach((rater, raterIndex) => {
    if (raterIndex >= users.length - 3) return; // last three still have it to do
    users.forEach((ratee, rateeIndex) => {
      if (rater.id === ratee.id) return;
      const noise = (rand() - 0.5) * 1.2;
      const score = Math.min(
        5,
        Math.max(1, Math.round(SEED_PLAYERS[rateeIndex].skill + noise)),
      ) as RankValue;
      ratings.push({
        tournamentId: tournament.id,
        raterId: rater.id,
        rateeId: ratee.id,
        score,
        updatedAt: iso(-3_000_000 + raterIndex * 1000 + rateeIndex),
      });
    });
  });

  return {
    users,
    pairings: [],
    tournaments: [tournament],
    registrations,
    ratings,
    rounds,
    roundVotes: [],
    soloResults,
    teams: [],
    finalsResults: [],
  };
}

// Survive Vite HMR: without this every edit would reset the demo tournament.
const globalKey = "__pubgTourneyMemoryStore__";
const globalRef = globalThis as typeof globalThis & { [globalKey]?: MemoryData };
const data: MemoryData = (globalRef[globalKey] ??= seedData());

const clone = <T,>(value: T): T => structuredClone(value);
const nowIso = () => new Date().toISOString();

function roundIdsFor(tournamentId: string, stage?: Stage): Set<string> {
  return new Set(
    data.rounds
      .filter((r) => r.tournamentId === tournamentId && (!stage || r.stage === stage))
      .map((r) => r.id),
  );
}

/**
 * In-memory Store used when SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are unset.
 * State lives for the lifetime of the dev server only — it is a demo harness,
 * not a database.
 */
export const memoryStore: Store = {
  kind: "memory",

  async getUser(id) {
    return clone(data.users.find((u) => u.id === id) ?? null);
  },

  async listUsers() {
    return clone(data.users);
  },

  async createUser(input: NewUser) {
    if (data.users.some((u) => u.displayName.toLowerCase() === input.displayName.toLowerCase())) {
      throw new UsernameTakenError(input.displayName);
    }

    const user: AppUser = {
      id: crypto.randomUUID(),
      displayName: input.displayName,
      avatarUrl: input.avatarUrl ?? null,
      pubgName: null,
      selfRank: null,
      onboardedAt: null,
      // First account to ever sign in runs the show.
      isAdmin: input.isAdmin ?? data.users.every((u) => !u.isAdmin),
      createdAt: nowIso(),
    };
    data.users.push(user);
    return clone(user);
  },

  async updateUser(id, patch: UserPatch) {
    const user = data.users.find((u) => u.id === id);
    if (!user) throw new Error(`No such user: ${id}`);
    if (
      patch.displayName !== undefined &&
      data.users.some(
        (u) => u.id !== id && u.displayName.toLowerCase() === patch.displayName!.toLowerCase(),
      )
    ) {
      throw new UsernameTakenError(patch.displayName);
    }
    Object.assign(user, patch);
    return clone(user);
  },

  async createPairing(userId, ttlMs) {
    let code = "";
    do {
      code = Array.from(
        { length: 6 },
        () => PAIRING_ALPHABET[Math.floor(Math.random() * PAIRING_ALPHABET.length)],
      ).join("");
    } while (data.pairings.some((p) => p.code === code && !p.consumed));

    const pairing = {
      code,
      userId,
      expiresAt: new Date(Date.now() + ttlMs).toISOString(),
      consumed: false,
    };
    data.pairings.push(pairing);
    return { code, userId, expiresAt: pairing.expiresAt };
  },

  async consumePairing(code) {
    const pairing = data.pairings.find(
      (p) => p.code === code.toUpperCase() && !p.consumed && new Date(p.expiresAt) > new Date(),
    );
    if (!pairing) return null;
    pairing.consumed = true;
    return clone(data.users.find((u) => u.id === pairing.userId) ?? null);
  },

  async listTournaments() {
    return clone(
      [...data.tournaments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  },

  async getTournament(id) {
    return clone(data.tournaments.find((t) => t.id === id) ?? null);
  },

  async createTournament(input) {
    const tournament: Tournament = {
      id: crypto.randomUUID(),
      name: input.name,
      phase: "registration",
      squadSize: input.squadSize,
      maxPlayers: input.maxPlayers,
      settings: {},
      createdBy: input.createdBy,
      createdAt: nowIso(),
    };
    data.tournaments.push(tournament);
    return clone(tournament);
  },

  async updateTournament(id, patch) {
    const tournament = data.tournaments.find((t) => t.id === id);
    if (!tournament) throw new Error(`No such tournament: ${id}`);
    Object.assign(tournament, patch);
    return clone(tournament);
  },

  async deleteTournament(id) {
    const roundIds = roundIdsFor(id);
    data.tournaments = data.tournaments.filter((t) => t.id !== id);
    data.registrations = data.registrations.filter((r) => r.tournamentId !== id);
    data.ratings = data.ratings.filter((r) => r.tournamentId !== id);
    data.rounds = data.rounds.filter((r) => r.tournamentId !== id);
    data.soloResults = data.soloResults.filter((r) => !roundIds.has(r.roundId));
    data.finalsResults = data.finalsResults.filter((r) => !roundIds.has(r.roundId));
    data.roundVotes = data.roundVotes.filter((v) => !roundIds.has(v.roundId));
    data.teams = data.teams.filter((t) => t.tournamentId !== id);
  },

  async flushAll(keepUserId) {
    data.users = data.users.filter((u) => u.id === keepUserId);
    data.pairings = data.pairings.filter((p) => p.userId === keepUserId);
    data.tournaments = [];
    data.registrations = [];
    data.ratings = [];
    data.rounds = [];
    data.roundVotes = [];
    data.soloResults = [];
    data.teams = [];
    data.finalsResults = [];
  },

  async listRegistrations(tournamentId) {
    return clone(
      data.registrations
        .filter((r) => r.tournamentId === tournamentId)
        .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt)),
    );
  },

  async register(tournamentId, userId) {
    if (
      data.registrations.some((r) => r.tournamentId === tournamentId && r.userId === userId)
    ) {
      return;
    }
    data.registrations.push({ tournamentId, userId, joinedAt: nowIso() });
  },

  async unregister(tournamentId, userId) {
    data.registrations = data.registrations.filter(
      (r) => !(r.tournamentId === tournamentId && r.userId === userId),
    );
  },

  async listRatings(tournamentId) {
    return clone(data.ratings.filter((r) => r.tournamentId === tournamentId));
  },

  async upsertRating(tournamentId, raterId, rateeId, score) {
    const existing = data.ratings.find(
      (r) =>
        r.tournamentId === tournamentId && r.raterId === raterId && r.rateeId === rateeId,
    );
    if (existing) {
      existing.score = score;
      existing.updatedAt = nowIso();
      return;
    }
    data.ratings.push({ tournamentId, raterId, rateeId, score, updatedAt: nowIso() });
  },

  async listRounds(tournamentId) {
    return clone(
      data.rounds
        .filter((r) => r.tournamentId === tournamentId)
        .sort((a, b) => a.stage.localeCompare(b.stage) || a.roundNo - b.roundNo),
    );
  },

  async getRound(id) {
    return clone(data.rounds.find((r) => r.id === id) ?? null);
  },

  async createRound(tournamentId, stage, map, fixed) {
    const existing = data.rounds.filter(
      (r) => r.tournamentId === tournamentId && r.stage === stage,
    );
    const round: Round = {
      id: crypto.randomUUID(),
      tournamentId,
      stage,
      roundNo: fixed?.roundNo ?? existing.reduce((max, r) => Math.max(max, r.roundNo), 0) + 1,
      map,
      teamSize: fixed?.teamSize ?? null,
      perspective: fixed?.perspective ?? null,
      createdAt: nowIso(),
    };
    data.rounds.push(round);
    return clone(round);
  },

  async updateRound(id, patch) {
    const round = data.rounds.find((r) => r.id === id);
    if (!round) throw new Error(`No such round: ${id}`);
    Object.assign(round, patch);
    return clone(round);
  },

  async deleteRound(roundId) {
    data.rounds = data.rounds.filter((r) => r.id !== roundId);
    data.soloResults = data.soloResults.filter((r) => r.roundId !== roundId);
    data.finalsResults = data.finalsResults.filter((r) => r.roundId !== roundId);
    data.roundVotes = data.roundVotes.filter((v) => v.roundId !== roundId);
  },

  async listRoundVotes(roundId) {
    return clone(data.roundVotes.filter((v) => v.roundId === roundId));
  },

  async upsertRoundVote(roundId, userId, category, choice) {
    const existing = data.roundVotes.find(
      (v) => v.roundId === roundId && v.userId === userId && v.category === category,
    );
    if (existing) {
      existing.choice = choice;
      existing.updatedAt = nowIso();
      return;
    }
    data.roundVotes.push({ roundId, userId, category, choice, updatedAt: nowIso() });
  },

  async listSoloResults(tournamentId) {
    const ids = roundIdsFor(tournamentId, "solo");
    return clone(data.soloResults.filter((r) => ids.has(r.roundId)));
  },

  async upsertSoloResult(result) {
    const existing = data.soloResults.find(
      (r) => r.roundId === result.roundId && r.userId === result.userId,
    );
    if (existing) {
      existing.placement = result.placement;
      existing.kills = result.kills;
      return;
    }
    data.soloResults.push({ ...result });
  },

  async listFinalsResults(tournamentId) {
    const ids = roundIdsFor(tournamentId, "finals");
    return clone(data.finalsResults.filter((r) => ids.has(r.roundId)));
  },

  async upsertFinalsResult(result) {
    const existing = data.finalsResults.find(
      (r) => r.roundId === result.roundId && r.teamId === result.teamId,
    );
    if (existing) {
      existing.placement = result.placement;
      existing.kills = result.kills;
      existing.memberIds = [...result.memberIds];
      return;
    }
    data.finalsResults.push({ ...result, memberIds: [...result.memberIds] });
  },

  async listTeams(tournamentId) {
    return clone(
      data.teams
        .filter((t) => t.tournamentId === tournamentId)
        .sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0)),
    );
  },

  async replaceTeams(tournamentId, teams) {
    // Finals results snapshot `memberIds` at save time, so they survive a
    // re-draft even though the team they were recorded for is about to vanish.
    data.teams = data.teams.filter((t) => t.tournamentId !== tournamentId);
    teams.forEach((t, index) => {
      data.teams.push({
        id: crypto.randomUUID(),
        tournamentId,
        name: t.name,
        seed: index + 1,
        memberIds: [...t.memberIds],
      });
    });
  },
};
