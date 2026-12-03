import { data, type LoaderFunctionArgs } from "react-router";

import {
  buildFinalsRoundViews,
  ensureFreshTeamDraft,
  loadFinals,
  loadRoster,
  loadRoundVoting,
  requireTournament,
} from "~/lib/boards.server";
import { requireOnboardedUser } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";

/**
 * Data-only route behind the round popup in the tournament header: one
 * finals round's voting state and its lineup (or results) in a single
 * request. Votes and closing the vote still post to the round-vote route's
 * action — this only reads.
 */
export async function loader({ request, params }: LoaderFunctionArgs) {
  const user = await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId!);

  const round = await getStore().getRound(params.roundId!);
  if (!round || round.tournamentId !== tournament.id || round.stage !== "finals") {
    throw data("Kolo nenalezeno", { status: 404 });
  }

  const roster = await loadRoster(tournament);
  // Same as the results page: the next round's teams exist the moment
  // anyone looks at it.
  await ensureFreshTeamDraft(tournament, await loadFinals(tournament), roster);
  const [finals, voting] = await Promise.all([
    loadFinals(tournament),
    loadRoundVoting(round, user.id),
  ]);
  const view = buildFinalsRoundViews(tournament, finals, roster).find((v) => v.id === round.id)!;

  return {
    tournamentId: tournament.id,
    isAdmin: user.isAdmin,
    isRegistered: roster.players.some((p) => p.id === user.id),
    totalPlayers: roster.players.length,
    round: {
      id: round.id,
      roundNo: round.roundNo,
      map: round.map,
      perspective: round.perspective,
      // FPP/TPP is voted in every finals round, like the map.
      votesPerspective: true,
      formatLabel: view.formatLabel,
      played: view.played,
      pending: view.pending,
      isSolo: round.teamSize === null,
    },
    rows: view.rows,
    voting: {
      mapTally: voting.mapTally,
      perspectiveTally: voting.perspectiveTally,
      myMapVote: voting.myMapVote,
      myPerspectiveVote: voting.myPerspectiveVote,
      mapVoters: voting.mapVoters,
      perspectiveVoters: voting.perspectiveVoters,
    },
  };
}

export type RoundPopupData = Awaited<ReturnType<typeof loader>>;
