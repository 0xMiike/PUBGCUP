import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { env } from "../env.server";
import {
  UsernameTakenError,
  type AppUser,
  type FinalsResult,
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
  type TournamentSettings,
  type VoteCategory,
} from "./types";

const PAIRING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I/O/0/1
const UNIQUE_VIOLATION = "23505";

let client: SupabaseClient | null = null;

/**
 * Service-role client. This bypasses RLS, so it must only ever be reached from
 * loaders/actions after the session cookie has been checked — never shipped to
 * the browser.
 */
function sb(): SupabaseClient {
  if (!client) {
    client = createClient(env.supabaseUrl!, env.supabaseServiceRoleKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

/** Supabase returns `{ data, error }`; surface errors instead of silently nulling. */
function unwrap<T>(result: { data: T; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`${what}: ${result.error.message}`);
  return result.data;
}

// ------------------------------------------------------------------- mappers

type UserRow = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  pubg_name: string | null;
  self_rank: AppUser["selfRank"];
  onboarded_at: string | null;
  is_admin: boolean;
  created_at: string;
};

const USER_COLUMNS =
  "id, display_name, avatar_url, pubg_name, self_rank, onboarded_at, is_admin, created_at";

function toUser(row: UserRow): AppUser {
  return {
    id: row.id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    pubgName: row.pubg_name,
    selfRank: row.self_rank,
    onboardedAt: row.onboarded_at,
    isAdmin: row.is_admin,
    createdAt: row.created_at,
  };
}

type TournamentRow = {
  id: string;
  name: string;
  phase: Tournament["phase"];
  squad_size: number;
  max_players: number;
  settings: TournamentSettings | null;
  created_by: string | null;
  created_at: string;
};

const TOURNAMENT_COLUMNS =
  "id, name, phase, squad_size, max_players, settings, created_by, created_at";

function toTournament(row: TournamentRow): Tournament {
  return {
    id: row.id,
    name: row.name,
    phase: row.phase,
    squadSize: row.squad_size,
    maxPlayers: row.max_players,
    settings: row.settings ?? {},
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

type RoundRow = {
  id: string;
  tournament_id: string;
  stage: Stage;
  round_no: number;
  map: string | null;
  team_size: number | null;
  perspective: Round["perspective"];
  created_at: string;
};

const ROUND_COLUMNS =
  "id, tournament_id, stage, round_no, map, team_size, perspective, created_at";

function toRound(row: RoundRow): Round {
  return {
    id: row.id,
    tournamentId: row.tournament_id,
    stage: row.stage,
    roundNo: row.round_no,
    map: row.map,
    teamSize: row.team_size,
    perspective: row.perspective,
    createdAt: row.created_at,
  };
}

/** Round ids for one stage — results tables key off rounds, not tournaments. */
async function roundIds(tournamentId: string, stage: Stage): Promise<string[]> {
  const rows = unwrap(
    await sb()
      .from("rounds")
      .select("id")
      .eq("tournament_id", tournamentId)
      .eq("stage", stage),
    "list round ids",
  ) as Array<{ id: string }>;
  return rows.map((r) => r.id);
}

// --------------------------------------------------------------------- store

export const supabaseStore: Store = {
  kind: "supabase",

  async getUser(id) {
    const row = unwrap(
      await sb().from("app_users").select(USER_COLUMNS).eq("id", id).maybeSingle(),
      "get user",
    ) as UserRow | null;
    return row ? toUser(row) : null;
  },

  async listUsers() {
    const rows = unwrap(
      await sb().from("app_users").select(USER_COLUMNS).order("created_at"),
      "list users",
    ) as UserRow[];
    return rows.map(toUser);
  },

  async createUser(input) {
    let isAdmin = input.isAdmin;
    if (isAdmin === undefined) {
      // First account to ever sign in runs the show.
      const { count, error } = await sb()
        .from("app_users")
        .select("id", { count: "exact", head: true })
        .eq("is_admin", true);
      if (error) throw new Error(`count admins: ${error.message}`);
      isAdmin = (count ?? 0) === 0;
    }

    const { data: row, error } = await sb()
      .from("app_users")
      .insert({
        display_name: input.displayName,
        avatar_url: input.avatarUrl ?? null,
        is_admin: isAdmin,
      })
      .select(USER_COLUMNS)
      .single();

    if (error) {
      // The unique index on lower(display_name) is the only unique constraint
      // left on this table, so any 23505 here means the name is taken.
      if (error.code === UNIQUE_VIOLATION) throw new UsernameTakenError(input.displayName);
      throw new Error(`create user: ${error.message}`);
    }
    return toUser(row as UserRow);
  },

  async updateUser(id, patch) {
    const changes: Record<string, unknown> = {};
    if (patch.displayName !== undefined) changes.display_name = patch.displayName;
    if (patch.avatarUrl !== undefined) changes.avatar_url = patch.avatarUrl;
    if (patch.pubgName !== undefined) changes.pubg_name = patch.pubgName;
    if (patch.selfRank !== undefined) changes.self_rank = patch.selfRank;
    if (patch.onboardedAt !== undefined) changes.onboarded_at = patch.onboardedAt;
    if (patch.isAdmin !== undefined) changes.is_admin = patch.isAdmin;

    // PostgREST treats an empty PATCH body as matching no rows, and `.single()`
    // then fails with "Cannot coerce the result to a single JSON object".
    // Having nothing to change is not an error — hand back the row as it stands.
    if (Object.keys(changes).length === 0) {
      const current = await supabaseStore.getUser(id);
      if (!current) throw new Error(`update user: no user with id ${id}`);
      return current;
    }

    const { data: row, error } = await sb()
      .from("app_users")
      .update(changes)
      .eq("id", id)
      .select(USER_COLUMNS)
      .maybeSingle();

    if (error) {
      if (error.code === UNIQUE_VIOLATION && patch.displayName !== undefined) {
        throw new UsernameTakenError(patch.displayName);
      }
      throw new Error(`update user: ${error.message}`);
    }
    // maybeSingle rather than single, so a genuinely missing row says so plainly.
    if (!row) throw new Error(`update user: no user with id ${id}`);
    return toUser(row as UserRow);
  },

  async createPairing(userId, ttlMs): Promise<Pairing> {
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = Array.from(
        { length: 6 },
        () => PAIRING_ALPHABET[Math.floor(Math.random() * PAIRING_ALPHABET.length)],
      ).join("");

      const { error } = await sb()
        .from("device_pairings")
        .insert({ code, user_id: userId, expires_at: expiresAt });

      if (!error) return { code, userId, expiresAt };
      if (error.code !== UNIQUE_VIOLATION) {
        throw new Error(`create pairing: ${error.message}`);
      }
    }
    throw new Error("create pairing: could not allocate an unused code");
  },

  async consumePairing(code) {
    // Claim and read in one statement so two devices can't share a code.
    const claimed = unwrap(
      await sb()
        .from("device_pairings")
        .update({ consumed_at: new Date().toISOString() })
        .eq("code", code.toUpperCase())
        .is("consumed_at", null)
        .gt("expires_at", new Date().toISOString())
        .select("user_id")
        .maybeSingle(),
      "consume pairing",
    ) as { user_id: string } | null;

    if (!claimed) return null;
    return supabaseStore.getUser(claimed.user_id);
  },

  async listTournaments() {
    const rows = unwrap(
      await sb()
        .from("tournaments")
        .select(TOURNAMENT_COLUMNS)
        .order("created_at", { ascending: false }),
      "list tournaments",
    ) as TournamentRow[];
    return rows.map(toTournament);
  },

  async getTournament(id) {
    const row = unwrap(
      await sb().from("tournaments").select(TOURNAMENT_COLUMNS).eq("id", id).maybeSingle(),
      "get tournament",
    ) as TournamentRow | null;
    return row ? toTournament(row) : null;
  },

  async createTournament(input) {
    const row = unwrap(
      await sb()
        .from("tournaments")
        .insert({
          name: input.name,
          squad_size: input.squadSize,
          max_players: input.maxPlayers,
          created_by: input.createdBy,
        })
        .select(TOURNAMENT_COLUMNS)
        .single(),
      "create tournament",
    ) as TournamentRow;
    return toTournament(row);
  },

  async updateTournament(id, patch) {
    const row = unwrap(
      await sb()
        .from("tournaments")
        .update({
          ...(patch.name !== undefined && { name: patch.name }),
          ...(patch.phase !== undefined && { phase: patch.phase }),
          ...(patch.squadSize !== undefined && { squad_size: patch.squadSize }),
          ...(patch.maxPlayers !== undefined && { max_players: patch.maxPlayers }),
          ...(patch.settings !== undefined && { settings: patch.settings }),
        })
        .eq("id", id)
        .select(TOURNAMENT_COLUMNS)
        .single(),
      "update tournament",
    ) as TournamentRow;
    return toTournament(row);
  },

  async deleteTournament(id) {
    // registrations / peer_ratings / rounds / teams (+ their own children) cascade from tournaments.
    const { error } = await sb().from("tournaments").delete().eq("id", id);
    if (error) throw new Error(`delete tournament: ${error.message}`);
  },

  async flushAll(keepUserId) {
    // Rounds, teams, results, ratings and registrations cascade from
    // tournaments; pairings and cached stats cascade from app_users.
    const tournaments = await sb().from("tournaments").delete().not("id", "is", null);
    if (tournaments.error) throw new Error(`flush tournaments: ${tournaments.error.message}`);
    const users = await sb().from("app_users").delete().neq("id", keepUserId);
    if (users.error) throw new Error(`flush users: ${users.error.message}`);
  },

  async listRegistrations(tournamentId) {
    const rows = unwrap(
      await sb()
        .from("registrations")
        .select("tournament_id, user_id, joined_at")
        .eq("tournament_id", tournamentId)
        .order("joined_at"),
      "list registrations",
    ) as Array<{ tournament_id: string; user_id: string; joined_at: string }>;
    return rows.map(
      (r): Registration => ({
        tournamentId: r.tournament_id,
        userId: r.user_id,
        joinedAt: r.joined_at,
      }),
    );
  },

  async register(tournamentId, userId) {
    const { error } = await sb()
      .from("registrations")
      .upsert(
        { tournament_id: tournamentId, user_id: userId },
        { onConflict: "tournament_id,user_id", ignoreDuplicates: true },
      );
    if (error) throw new Error(`register: ${error.message}`);
  },

  async unregister(tournamentId, userId) {
    const { error } = await sb()
      .from("registrations")
      .delete()
      .eq("tournament_id", tournamentId)
      .eq("user_id", userId);
    if (error) throw new Error(`unregister: ${error.message}`);
  },

  async listRatings(tournamentId) {
    const rows = unwrap(
      await sb()
        .from("peer_ratings")
        .select("tournament_id, rater_id, ratee_id, score, updated_at")
        .eq("tournament_id", tournamentId),
      "list ratings",
    ) as Array<{
      tournament_id: string;
      rater_id: string;
      ratee_id: string;
      score: PeerRating["score"];
      updated_at: string;
    }>;
    return rows.map(
      (r): PeerRating => ({
        tournamentId: r.tournament_id,
        raterId: r.rater_id,
        rateeId: r.ratee_id,
        score: r.score,
        updatedAt: r.updated_at,
      }),
    );
  },

  async upsertRating(tournamentId, raterId, rateeId, score) {
    const { error } = await sb().from("peer_ratings").upsert(
      {
        tournament_id: tournamentId,
        rater_id: raterId,
        ratee_id: rateeId,
        score,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "tournament_id,rater_id,ratee_id" },
    );
    if (error) throw new Error(`upsert rating: ${error.message}`);
  },

  async listRounds(tournamentId) {
    const rows = unwrap(
      await sb()
        .from("rounds")
        .select(ROUND_COLUMNS)
        .eq("tournament_id", tournamentId)
        .order("stage")
        .order("round_no"),
      "list rounds",
    ) as RoundRow[];
    return rows.map(toRound);
  },

  async getRound(id) {
    const row = unwrap(
      await sb().from("rounds").select(ROUND_COLUMNS).eq("id", id).maybeSingle(),
      "get round",
    ) as RoundRow | null;
    return row ? toRound(row) : null;
  },

  async createRound(tournamentId, stage, map, fixed) {
    let roundNo = fixed?.roundNo;
    if (roundNo === undefined) {
      const existing = unwrap(
        await sb()
          .from("rounds")
          .select("round_no")
          .eq("tournament_id", tournamentId)
          .eq("stage", stage)
          .order("round_no", { ascending: false })
          .limit(1),
        "next round number",
      ) as Array<{ round_no: number }>;
      roundNo = (existing[0]?.round_no ?? 0) + 1;
    }

    const row = unwrap(
      await sb()
        .from("rounds")
        .insert({
          tournament_id: tournamentId,
          stage,
          round_no: roundNo,
          map,
          team_size: fixed?.teamSize ?? null,
          perspective: fixed?.perspective ?? null,
        })
        .select(ROUND_COLUMNS)
        .single(),
      "create round",
    ) as RoundRow;
    return toRound(row);
  },

  async updateRound(id, patch) {
    const row = unwrap(
      await sb()
        .from("rounds")
        .update({
          ...(patch.map !== undefined && { map: patch.map }),
          ...(patch.teamSize !== undefined && { team_size: patch.teamSize }),
          ...(patch.perspective !== undefined && { perspective: patch.perspective }),
        })
        .eq("id", id)
        .select(ROUND_COLUMNS)
        .single(),
      "update round",
    ) as RoundRow;
    return toRound(row);
  },

  async listRoundVotes(roundId) {
    const rows = unwrap(
      await sb()
        .from("round_votes")
        .select("round_id, user_id, category, choice, updated_at")
        .eq("round_id", roundId),
      "list round votes",
    ) as Array<{
      round_id: string;
      user_id: string;
      category: VoteCategory;
      choice: string;
      updated_at: string;
    }>;
    return rows.map(
      (r): RoundVote => ({
        roundId: r.round_id,
        userId: r.user_id,
        category: r.category,
        choice: r.choice,
        updatedAt: r.updated_at,
      }),
    );
  },

  async upsertRoundVote(roundId, userId, category, choice) {
    const { error } = await sb().from("round_votes").upsert(
      {
        round_id: roundId,
        user_id: userId,
        category,
        choice,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "round_id,user_id,category" },
    );
    if (error) throw new Error(`upsert round vote: ${error.message}`);
  },

  async deleteRound(roundId) {
    // solo_results / finals_results / round_votes cascade from rounds.
    const { error } = await sb().from("rounds").delete().eq("id", roundId);
    if (error) throw new Error(`delete round: ${error.message}`);
  },

  async listSoloResults(tournamentId) {
    const ids = await roundIds(tournamentId, "solo");
    if (ids.length === 0) return [];
    const rows = unwrap(
      await sb()
        .from("solo_results")
        .select("round_id, user_id, placement, kills")
        .in("round_id", ids),
      "list solo results",
    ) as Array<{ round_id: string; user_id: string; placement: number; kills: number }>;
    return rows.map(
      (r): SoloResult => ({
        roundId: r.round_id,
        userId: r.user_id,
        placement: r.placement,
        kills: r.kills,
      }),
    );
  },

  async upsertSoloResult(result) {
    const { error } = await sb().from("solo_results").upsert(
      {
        round_id: result.roundId,
        user_id: result.userId,
        placement: result.placement,
        kills: result.kills,
      },
      { onConflict: "round_id,user_id" },
    );
    if (error) throw new Error(`upsert solo result: ${error.message}`);
  },

  async listFinalsResults(tournamentId) {
    const ids = await roundIds(tournamentId, "finals");
    if (ids.length === 0) return [];
    const rows = unwrap(
      await sb()
        .from("finals_results")
        .select("round_id, team_id, member_ids, placement, kills")
        .in("round_id", ids),
      "list finals results",
    ) as Array<{
      round_id: string;
      team_id: string;
      member_ids: string[];
      placement: number;
      kills: number;
    }>;
    return rows.map(
      (r): FinalsResult => ({
        roundId: r.round_id,
        teamId: r.team_id,
        memberIds: r.member_ids,
        placement: r.placement,
        kills: r.kills,
      }),
    );
  },

  async upsertFinalsResult(result) {
    const { error } = await sb().from("finals_results").upsert(
      {
        round_id: result.roundId,
        team_id: result.teamId,
        member_ids: result.memberIds,
        placement: result.placement,
        kills: result.kills,
      },
      { onConflict: "round_id,team_id" },
    );
    if (error) throw new Error(`upsert finals result: ${error.message}`);
  },

  async listTeams(tournamentId) {
    const teamRows = unwrap(
      await sb()
        .from("teams")
        .select("id, tournament_id, name, seed")
        .eq("tournament_id", tournamentId)
        .order("seed"),
      "list teams",
    ) as Array<{ id: string; tournament_id: string; name: string; seed: number | null }>;

    if (teamRows.length === 0) return [];

    const memberRows = unwrap(
      await sb()
        .from("team_members")
        .select("team_id, user_id")
        .in(
          "team_id",
          teamRows.map((t) => t.id),
        ),
      "list team members",
    ) as Array<{ team_id: string; user_id: string }>;

    const membersByTeam = new Map<string, string[]>();
    for (const m of memberRows) {
      const list = membersByTeam.get(m.team_id) ?? [];
      list.push(m.user_id);
      membersByTeam.set(m.team_id, list);
    }

    return teamRows.map(
      (t): Team => ({
        id: t.id,
        tournamentId: t.tournament_id,
        name: t.name,
        seed: t.seed,
        memberIds: membersByTeam.get(t.id) ?? [],
      }),
    );
  },

  async replaceTeams(tournamentId, teams) {
    // team_members cascades from teams; finals_results does not — it
    // snapshots `member_ids` at save time precisely so it survives this.
    const { error: deleteError } = await sb()
      .from("teams")
      .delete()
      .eq("tournament_id", tournamentId);
    if (deleteError) throw new Error(`clear teams: ${deleteError.message}`);

    if (teams.length === 0) return;

    const inserted = unwrap(
      await sb()
        .from("teams")
        .insert(
          teams.map((t, index) => ({
            tournament_id: tournamentId,
            name: t.name,
            seed: index + 1,
          })),
        )
        .select("id, seed"),
      "insert teams",
    ) as Array<{ id: string; seed: number }>;

    const idBySeed = new Map(inserted.map((t) => [t.seed, t.id]));
    const members = teams.flatMap((t, index) =>
      t.memberIds.map((userId) => ({
        team_id: idBySeed.get(index + 1)!,
        user_id: userId,
      })),
    );

    if (members.length > 0) {
      const { error } = await sb().from("team_members").insert(members);
      if (error) throw new Error(`insert team members: ${error.message}`);
    }
  },

};
