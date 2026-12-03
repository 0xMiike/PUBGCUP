import { data, redirect } from "react-router";

import { playerName } from "./format";
import {
  buildTeams,
  computeSkillScores,
  defaultTeamName,
  NEUTRAL_SCORE,
  type Draft,
  type SkillInput,
  type SkillRow,
} from "./skill";
import { getStore } from "./store/index.server";
import type {
  AppUser,
  FinalsResult,
  Round,
  SoloResult,
  Stage,
  Team,
  Tournament,
} from "./store/types";
import {
  DEFAULT_FINALS_PLACEMENT,
  DEFAULT_KILL_POINTS,
  DEFAULT_SOLO_PLACEMENT,
  FINALS_SCHEDULE,
  finalsRoundLabel,
  nextTeamRound,
  type Perspective,
  standings,
  suggestedTeamSize,
  type ScoringConfig,
  type StandingRow,
} from "./tournament";
import { leadingChoice, tallyVotes, type VoteCount } from "./voting";

/**
 * Read models shared by the tournament routes. Keeping the aggregation here means
 * loaders stay thin and every page scores results the same way.
 */

export function scoringFor(tournament: Tournament, stage: Stage): ScoringConfig {
  const { settings } = tournament;
  return {
    placement:
      (stage === "solo" ? settings.placementSolo : settings.placementFinals) ??
      (stage === "solo" ? DEFAULT_SOLO_PLACEMENT : DEFAULT_FINALS_PLACEMENT),
    killPoints: settings.killPoints ?? DEFAULT_KILL_POINTS,
  };
}

export async function requireTournament(id: string | undefined): Promise<Tournament> {
  const tournament = id ? await getStore().getTournament(id) : null;
  if (!tournament) throw data("Turnaj nenalezen", { status: 404 });
  return tournament;
}

// ----------------------------------------------------------------- the roster

export type Roster = {
  /** registered players, in join order */
  players: AppUser[];
  /** every known user, for admin screens and name lookups */
  allUsers: AppUser[];
  byId: Map<string, AppUser>;
};

export async function loadRoster(tournament: Tournament): Promise<Roster> {
  const store = getStore();
  const [registrations, allUsers] = await Promise.all([
    store.listRegistrations(tournament.id),
    store.listUsers(),
  ]);

  const byId = new Map(allUsers.map((u) => [u.id, u]));
  const players = registrations
    .map((r) => byId.get(r.userId))
    .filter((u): u is AppUser => Boolean(u));

  return { players, allUsers, byId };
}

// ------------------------------------------------------------- the solo stage

export type SoloBoard = {
  rounds: Round[];
  results: SoloResult[];
  table: StandingRow[];
  /** round id -> player id -> result, for the results-entry grid */
  byRound: Map<string, Map<string, SoloResult>>;
};

export async function loadSolo(tournament: Tournament): Promise<SoloBoard> {
  const store = getStore();
  const [allRounds, results] = await Promise.all([
    store.listRounds(tournament.id),
    store.listSoloResults(tournament.id),
  ]);

  const rounds = allRounds
    .filter((r) => r.stage === "solo")
    .sort((a, b) => a.roundNo - b.roundNo);

  const byRound = new Map<string, Map<string, SoloResult>>();
  for (const result of results) {
    const perRound = byRound.get(result.roundId) ?? new Map<string, SoloResult>();
    perRound.set(result.userId, result);
    byRound.set(result.roundId, perRound);
  }

  const table = standings(
    results.map((r) => ({
      roundId: r.roundId,
      entityId: r.userId,
      placement: r.placement,
      kills: r.kills,
    })),
    scoringFor(tournament, "solo"),
  );

  return { rounds, results, table, byRound };
}

/**
 * The tournament walks lobby → skill rating → overview, and the first two
 * steps are a single bare page each. Overview pages call this from their
 * loader so a visit during either step lands on the step instead.
 * (Checked per route rather than by comparing URLs in the layout: data
 * requests carry their own `.data` URLs, which never match a page path.)
 */
export function redirectToActiveStep(tournament: Tournament): void {
  if (tournament.phase === "registration") throw redirect(`/t/${tournament.id}`);
  if (tournament.phase === "ranking") throw redirect(`/t/${tournament.id}/rank`);
}

// ------------------------------------------------------------ skill scores

export type PlayerSkill = SkillRow & { user: AppUser };

export type SkillBoard = {
  rows: PlayerSkill[];
  byUserId: Map<string, PlayerSkill>;
  /** registered players who have graded everyone else */
  ratersDone: number;
  totalRaters: number;
  /** how many grades each player owes: everyone on the roster but themselves */
  expectedPerRater: number;
};

/**
 * Blend each registered player's self-assessment with the grades their peers
 * gave them, and report how far the rating round has got.
 */
export async function loadSkill(
  tournament: Tournament,
  roster: Roster,
): Promise<SkillBoard> {
  const ratings = await getStore().listRatings(tournament.id);
  const registered = new Set(roster.players.map((p) => p.id));

  // Someone who left the roster must not keep skewing scores or the progress count.
  const live = ratings.filter(
    (r) => registered.has(r.raterId) && registered.has(r.rateeId),
  );

  const inputs: SkillInput[] = roster.players.map((player) => ({
    userId: player.id,
    selfRank: player.selfRank,
    peerRatings: live.filter((r) => r.rateeId === player.id).map((r) => r.score),
  }));

  const rows = computeSkillScores(inputs)
    .map((row) => {
      const user = roster.byId.get(row.userId);
      return user ? { ...row, user } : null;
    })
    .filter((row): row is PlayerSkill => row !== null);

  const expectedPerRater = Math.max(0, roster.players.length - 1);
  const submittedByRater = new Map<string, number>();
  for (const r of live) {
    submittedByRater.set(r.raterId, (submittedByRater.get(r.raterId) ?? 0) + 1);
  }

  return {
    rows,
    byUserId: new Map(rows.map((row) => [row.userId, row])),
    ratersDone: roster.players.filter(
      (p) => expectedPerRater > 0 && (submittedByRater.get(p.id) ?? 0) >= expectedPerRater,
    ).length,
    totalRaters: roster.players.length,
    expectedPerRater,
  };
}

// ------------------------------------------------------------- the finals

export type FinalsBoard = {
  rounds: Round[];
  /** The currently drafted teams — only valid for whichever round is next to play. */
  teams: Team[];
  results: FinalsResult[];
  /** Per-player standings: a team round credits the result to every member. */
  table: StandingRow[];
  /** round id -> result-row key (team id, or the player's own id for the solo decider) -> result */
  byRound: Map<string, Map<string, FinalsResult>>;
  teamById: Map<string, Team>;
};

/**
 * The finals are a fixed 5-round schedule, not something the admin assembles —
 * create whichever of the 5 fixed rounds don't exist yet. Idempotent, so any
 * page visit (not just an explicit admin action) can call it safely.
 *
 * `playerCount` decides whether the schedule's two nominal trio rounds
 * actually play as trio or get downgraded to duo (see `suggestedTeamSize`).
 * That is re-decided on every call, not just at creation: a round created
 * while the lobby was still under the trio threshold keeps re-checking
 * against the current roster until it's actually played, so a lobby that
 * grows past 11 before that round airs still gets trio. Once results exist
 * for it, its format is history and stays put.
 */
export async function ensureFinalsSchedule(
  tournament: Tournament,
  playerCount: number,
): Promise<void> {
  const store = getStore();
  const [existing, results] = await Promise.all([
    store.listRounds(tournament.id),
    store.listFinalsResults(tournament.id),
  ]);
  const finalsRounds = existing.filter((r) => r.stage === "finals");
  const byRoundNo = new Map(finalsRounds.map((r) => [r.roundNo, r]));
  const playedRoundIds = new Set(results.map((r) => r.roundId));

  for (const scheduled of FINALS_SCHEDULE) {
    const teamSize =
      scheduled.teamSize === 3 ? suggestedTeamSize(playerCount) : scheduled.teamSize;
    const current = byRoundNo.get(scheduled.roundNo);

    if (!current) {
      await store.createRound(tournament.id, "finals", null, { ...scheduled, teamSize });
      continue;
    }

    // Rounds created before FPP/TPP became a vote carry the old fixed
    // perspective. A vote only ever decides map and perspective together, so
    // a perspective without a map can only be that leftover — clear it so the
    // round gets voted like the rest.
    if (current.map === null && current.perspective !== null && !playedRoundIds.has(current.id)) {
      await store.updateRound(current.id, { perspective: null });
    }

    if (
      scheduled.teamSize === 3 &&
      current.teamSize !== teamSize &&
      !playedRoundIds.has(current.id)
    ) {
      await store.updateRound(current.id, { teamSize });
    }
  }
}

export async function loadFinals(tournament: Tournament): Promise<FinalsBoard> {
  const store = getStore();
  const [allRounds, teams, results] = await Promise.all([
    store.listRounds(tournament.id),
    store.listTeams(tournament.id),
    store.listFinalsResults(tournament.id),
  ]);

  const rounds = allRounds
    .filter((r) => r.stage === "finals")
    .sort((a, b) => a.roundNo - b.roundNo);

  const byRound = new Map<string, Map<string, FinalsResult>>();
  for (const result of results) {
    const perRound = byRound.get(result.roundId) ?? new Map<string, FinalsResult>();
    perRound.set(result.teamId, result);
    byRound.set(result.roundId, perRound);
  }

  // Team composition changes mid-tournament (trio for rounds 1-2, duo for
  // 3-4), so standings are kept per player: a team round's points go to every
  // snapshotted member, exactly like the solo decider's own per-player rows.
  const table = standings(
    results.flatMap((r) =>
      r.memberIds.map((userId) => ({
        roundId: r.roundId,
        entityId: userId,
        placement: r.placement,
        kills: r.kills,
      })),
    ),
    scoringFor(tournament, "finals"),
  );

  return {
    rounds,
    teams,
    results,
    table,
    byRound,
    teamById: new Map(teams.map((t) => [t.id, t])),
  };
}

/**
 * The tournament closes itself the moment every finals round (all 5, the
 * solo decider included) has a saved result — nobody has to remember to flip
 * a "mark complete" switch. Idempotent and safe from any page's loader;
 * returns the tournament as-is once already complete, or the freshly updated
 * one the instant the last round comes in, so the caller's own copy reflects
 * it without a second round-trip.
 */
export async function ensureTournamentClosed(
  tournament: Tournament,
  finals: FinalsBoard,
): Promise<Tournament> {
  if (tournament.phase === "complete") return tournament;
  const allPlayed =
    finals.rounds.length === FINALS_SCHEDULE.length &&
    finals.rounds.every((r) => (finals.byRound.get(r.id)?.size ?? 0) > 0);
  if (!allPlayed) return tournament;
  return getStore().updateTournament(tournament.id, { phase: "complete" });
}

/**
 * Each player's draft score: the skill score from the rating step, nothing
 * else. It is frozen once rating closes (no more votes can land) and is never
 * blended with match results, so the numbers the draft balances on stay the
 * same from the first team round to the last.
 */
export async function loadDraftPool(
  tournament: Tournament,
  roster: Roster,
): Promise<Map<string, number>> {
  const skill = await loadSkill(tournament, roster);
  return new Map(skill.rows.map((row) => [row.userId, row.score]));
}

/** Finals round numbers that already have at least one saved result. */
export function playedTeamRoundNos(finals: FinalsBoard): Set<number> {
  return new Set(
    finals.rounds
      .filter((r) => (finals.byRound.get(r.id)?.size ?? 0) > 0)
      .map((r) => r.roundNo),
  );
}

/**
 * Draft and persist a brand new set of teams for `teamRound`, replacing
 * whatever is currently live. The one place every "give me new teams" path
 * funnels through — the automatic draft-on-page-load, the Teams tab's
 * generate/redraft button, and the quick reshuffle on a round card.
 *
 * Stamps which round number the draft is for (`teamsDraftedForRound`) rather
 * than relying on comparing team membership against past results: two
 * consecutive rounds of the same size (e.g. the schedule's back-to-back duo
 * rounds 3-4) can legitimately redraw the exact same fairest pairing if
 * nothing has shifted the field's relative order, and flagging that as
 * "already used" left the admin stuck unable to produce anything the check
 * would accept.
 */
export async function redraftTeams(
  tournament: Tournament,
  roster: Roster,
  finals: FinalsBoard,
  teamRound: { roundNo: number; teamSize: number },
): Promise<Draft> {
  const scoreOf = await loadDraftPool(tournament, roster);
  const draft = buildTeams(
    roster.players.map((p) => ({ id: p.id, score: scoreOf.get(p.id) ?? NEUTRAL_SCORE })),
    teamRound.teamSize,
    // Fairly balanced either way — the seed only breaks ties and picks among
    // equally-good swaps, so a reshuffle is still a genuinely new draw.
    { seed: Math.floor(Math.random() * 2_000_000) },
  );

  const store = getStore();
  await store.replaceTeams(
    tournament.id,
    draft.teams.map((team, index) => ({ name: defaultTeamName(index), memberIds: team.memberIds })),
  );
  await store.updateTournament(tournament.id, {
    squadSize: teamRound.teamSize,
    // A brand new draft is never confirmed yet — the lock belonged to the
    // previous round's teams.
    settings: {
      ...tournament.settings,
      teamsDraftedForRound: teamRound.roundNo,
      teamsConfirmed: false,
    },
  });

  return draft;
}

/**
 * Every team round needs its own unique teams, so the draft for whichever
 * round is next is generated the moment it's needed — nobody has to visit
 * the Teams tab first just to see who they're playing with. Idempotent: does
 * nothing once a fresh, matching draft already exists (locked or not); the
 * admin can still reshuffle or swap players from the Teams tab afterwards.
 */
export async function ensureFreshTeamDraft(
  tournament: Tournament,
  finals: FinalsBoard,
  roster: Roster,
): Promise<void> {
  const needed = nextTeamRound(playedTeamRoundNos(finals), roster.players.length);
  if (needed === null) return; // round 5 is solo — nothing to draft

  const fresh = finals.teams.length > 0 && tournament.settings.teamsDraftedForRound === needed.roundNo;
  // The lock only protects the round it was confirmed for. Once that round
  // has been played the draft is spent, so the next round's teams are drawn
  // (and the lock lifted) automatically — no manual unlock + redraft each round.
  if (fresh) return;

  await redraftTeams(tournament, roster, finals, needed);
}

export type FinalsRoundRow = {
  /** Team id for a team round, or the player's own id for the solo decider. */
  key: string;
  title: string | null;
  memberIds: string[];
  names: string;
  avatarUrl: string | null;
  placement: number | null;
  kills: number;
};

export type FinalsRoundView = {
  id: string;
  roundNo: number;
  map: string | null;
  formatLabel: string;
  played: boolean;
  /** Map and/or perspective still need a lobby vote. */
  pending: boolean;
  /** A team round with no draft currently matching its format — nothing to enter yet. */
  needsDraft: boolean;
  requiredTeamSize: number | null;
  rows: FinalsRoundRow[];
};

/**
 * One round's result rows, for both the admin's entry form and any read-only
 * display. Every round gets its own unique teams — the live draft is only
 * offered for whichever round it was actually drafted for
 * (`teamsDraftedForRound`), so a FPP/TPP pair of rounds never silently
 * replays the same lineup twice.
 */
export function buildFinalsRoundViews(
  tournament: Tournament,
  finals: FinalsBoard,
  roster: Roster,
): FinalsRoundView[] {
  const nameOf = (id: string) => playerName(roster.byId.get(id));
  const avatarOf = (id: string) => roster.byId.get(id)?.avatarUrl ?? null;

  return finals.rounds.map((round) => {
    const saved = finals.byRound.get(round.id);
    const isSolo = round.teamSize === null;
    const played = Boolean(saved && saved.size > 0);

    let rows: FinalsRoundRow[];
    if (isSolo) {
      rows = roster.players.map((p) => {
        const existing = saved?.get(p.id);
        return {
          key: p.id,
          title: null,
          memberIds: [p.id],
          names: nameOf(p.id),
          avatarUrl: avatarOf(p.id),
          placement: existing?.placement ?? null,
          kills: existing?.kills ?? 0,
        };
      });
    } else if (played) {
      // Already played — render the frozen snapshot, immune to a later re-draft.
      rows = [...saved!.values()]
        .map((r) => ({
          key: r.teamId,
          title: finals.teamById.get(r.teamId)?.name ?? null,
          memberIds: r.memberIds,
          names: r.memberIds.map(nameOf).join(", "),
          avatarUrl: null,
          placement: r.placement,
          kills: r.kills,
        }))
        .sort((a, b) => a.key.localeCompare(b.key));
    } else if (
      finals.teams.length > 0 &&
      tournament.settings.teamsDraftedForRound === round.roundNo
    ) {
      // Not played yet, and the currently drafted teams are unique to this round.
      rows = finals.teams.map((t) => ({
        key: t.id,
        title: t.name,
        memberIds: t.memberIds,
        names: t.memberIds.map(nameOf).join(", "),
        avatarUrl: null,
        placement: null,
        kills: 0,
      }));
    } else {
      // Not played, and there is no fresh matching draft yet.
      rows = [];
    }

    // The label shows the team size actually played, not the round's stored
    // `teamSize` — the two can drift apart, because drafting a round only
    // ever updates `tournament.squadSize`, never the specific round row.
    const actualTeamSize = isSolo ? null : rows.length > 0 ? rows[0].memberIds.length : round.teamSize;

    return {
      id: round.id,
      roundNo: round.roundNo,
      map: round.map,
      formatLabel: finalsRoundLabel(actualTeamSize, round.perspective),
      played,
      pending: round.map === null || round.perspective === null,
      needsDraft: !isSolo && !played && rows.length === 0,
      requiredTeamSize: round.teamSize,
      rows,
    };
  });
}

// ---------------------------------------------------------------- next up

export type UpcomingRound = {
  id: string;
  stage: Stage;
  roundNo: number;
  /** null means not decided yet — shown as a "?" card until someone sets it. */
  map: string | null;
  teamSize: number | null;
  perspective: Round["perspective"];
  /** Finals rounds stay on this list once played (clickable into their results); solo rounds still drop off. */
  played: boolean;
};

/**
 * What the tournament header's "next up" widget shows, oldest first. The
 * fixed finals schedule is the whole point of the widget once it exists, so
 * those 5 rounds stay listed even after they're played — only the old
 * standalone solo-stage rounds drop off the moment they have a result.
 */
export async function loadUpcomingRounds(tournament: Tournament): Promise<UpcomingRound[]> {
  const store = getStore();
  const [rounds, soloResults, finalsResults] = await Promise.all([
    store.listRounds(tournament.id),
    store.listSoloResults(tournament.id),
    store.listFinalsResults(tournament.id),
  ]);

  const playedRoundIds = new Set([
    ...soloResults.map((r) => r.roundId),
    ...finalsResults.map((r) => r.roundId),
  ]);
  // The size actually played, keyed by round — can drift from the round's
  // own stored `teamSize` (see `buildFinalsRoundViews`).
  const playedTeamSizeByRound = new Map<string, number>();
  for (const r of finalsResults) {
    if (!playedTeamSizeByRound.has(r.roundId)) {
      playedTeamSizeByRound.set(r.roundId, r.memberIds.length);
    }
  }

  return rounds
    .filter((r) => r.stage === "finals" || !playedRoundIds.has(r.id))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((r) => ({
      id: r.id,
      stage: r.stage,
      roundNo: r.roundNo,
      map: r.map,
      // The solo decider's own results live in the same table (one row per
      // player, memberIds length 1) — never let that override its teamSize
      // away from null, or it reads as "Po 1" instead of "Sólo".
      teamSize: r.teamSize === null ? null : (playedTeamSizeByRound.get(r.id) ?? r.teamSize),
      perspective: r.perspective,
      played: playedRoundIds.has(r.id),
    }));
}

// ------------------------------------------------------------- round voting

export type RoundVoting = {
  round: Round;
  mapTally: VoteCount[];
  perspectiveTally: VoteCount[];
  /** The caller's own current pick in each category, or null if they haven't voted. */
  myMapVote: string | null;
  myPerspectiveVote: string | null;
  mapVoters: number;
  perspectiveVoters: number;
};

/**
 * Live vote tallies for one round's map and
 * perspective (FPP/TPP), both voted in every finals round.
 */
export async function loadRoundVoting(round: Round, userId: string): Promise<RoundVoting> {
  const votes = await getStore().listRoundVotes(round.id);
  const mapVotes = votes.filter((v) => v.category === "map");
  const perspectiveVotes = votes.filter((v) => v.category === "perspective");

  return {
    round,
    mapTally: tallyVotes(mapVotes.map((v) => v.choice)),
    perspectiveTally: tallyVotes(perspectiveVotes.map((v) => v.choice)),
    myMapVote: mapVotes.find((v) => v.userId === userId)?.choice ?? null,
    myPerspectiveVote: perspectiveVotes.find((v) => v.userId === userId)?.choice ?? null,
    mapVoters: mapVotes.length,
    perspectiveVoters: perspectiveVotes.length,
  };
}

/**
 * Settle a round's vote the moment every player on the roster has voted —
 * nobody has to wait for the admin to close it. Map and perspective (finals
 * rounds vote both) are only ever set together, once both are complete, so a
 * half-decided round never exists. Returns whether it resolved anything.
 */
export async function resolveVoteIfEveryoneVoted(round: Round, roster: Roster): Promise<boolean> {
  const playerIds = new Set(roster.players.map((p) => p.id));
  if (playerIds.size === 0) return false;

  const needsMap = round.map === null;
  const needsPerspective = round.stage === "finals" && round.perspective === null;
  if (!needsMap && !needsPerspective) return false;

  // Votes from someone who has since left the roster don't count either way.
  const votes = (await getStore().listRoundVotes(round.id)).filter((v) => playerIds.has(v.userId));
  const choicesFor = (category: "map" | "perspective") =>
    votes.filter((v) => v.category === category).map((v) => v.choice);
  const everyoneVoted = (category: "map" | "perspective") =>
    new Set(votes.filter((v) => v.category === category).map((v) => v.userId)).size >= playerIds.size;

  if (needsMap && !everyoneVoted("map")) return false;
  if (needsPerspective && !everyoneVoted("perspective")) return false;

  const patch: Partial<Pick<Round, "map" | "perspective">> = {};
  if (needsMap) patch.map = leadingChoice(tallyVotes(choicesFor("map")));
  if (needsPerspective) {
    patch.perspective = leadingChoice(tallyVotes(choicesFor("perspective"))) as Perspective | null;
  }
  await getStore().updateRound(round.id, patch);
  return true;
}

/** Parse a non-negative integer out of form data, or null when blank/invalid. */
export function intField(form: FormData, name: string): number | null {
  const raw = form.get(name);
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 ? value : null;
}
