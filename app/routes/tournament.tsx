import { Check, Shuffle } from "lucide-react";
import { NavLink, Link, Outlet, useFetcher, useLocation } from "react-router";

import { MapThumb, PhaseTrack } from "~/components/app-ui";
import {
  ensureFinalsSchedule,
  loadRoster,
  loadUpcomingRounds,
  requireTournament,
  type UpcomingRound,
} from "~/lib/boards.server";
import { PHASE_ACTIONS } from "~/lib/phases";
import { requireOnboardedUser } from "~/lib/session.server";
import { teamSizeLabel } from "~/lib/skill";
import type { Stage } from "~/lib/store/types";
import { finalsRoundLabel, nextTeamRound } from "~/lib/tournament";
import { cn } from "~/lib/utils";
import styles from "./tournament.module.scss";

import type { Route } from "./+types/tournament";

const STAGE_LABELS: Record<Stage, string> = {
  solo: "Sólo",
  finals: "Finále",
};

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    {
      title: loaderData
        ? `${loaderData.tournament.name} · PUBG LAN`
        : "Turnaj · PUBG LAN",
    },
  ];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId);
  const roster = await loadRoster(tournament);
  // The finals schedule is fixed and idempotent to create — this layout's
  // "Další kola" widget shows every finals round the moment it exists, so it
  // needs the schedule up front rather than waiting for someone to visit the
  // Finále tab first (that tab's own loader also calls this, redundantly but
  // harmlessly).
  await ensureFinalsSchedule(tournament, roster.players.length);
  const upcoming = await loadUpcomingRounds(tournament);

  // Which finals round the "Přelosovat" quick action on a round card should
  // target — every finals round is always listed in `upcoming`, played or
  // not, so its `played` flags are enough to tell which team round is next.
  const playedRoundNos = new Set(
    upcoming.filter((r) => r.stage === "finals" && r.played).map((r) => r.roundNo),
  );
  const neededTeamRoundNo =
    nextTeamRound(playedRoundNos, roster.players.length)?.roundNo ?? null;

  return {
    tournament,
    playerCount: roster.players.length,
    upcoming,
    isAdmin: user.isAdmin,
    neededTeamRoundNo,
  };
}

const TABS = [
  { to: ".", label: "Lobby", end: true },
  { to: "scoreboard", label: "Žebříček", end: false },
  { to: "rank", label: "Hodnocení", end: false },
  { to: "teams", label: "Týmy", end: false },
  { to: "finals", label: "Finále", end: false },
];

/**
 * What's coming up: one card per finals round (these stay listed even once
 * played, each clickable into its results) plus any old warm-up solo round
 * still waiting on a result. A round missing its map and/or mode shows a big
 * "?" and links to vote on it; once decided, the card shows the map art and
 * links to its results instead.
 *
 * Whichever team round is up next also gets a quick "Přelosovat" shuffle
 * button right on its card — the same redraft the Teams tab's own button
 * triggers, without having to leave whatever tab the admin is already on.
 */
function UpcomingRounds({
  tournamentId,
  rounds,
  canShuffle: allowShuffle,
  neededTeamRoundNo,
}: {
  tournamentId: string;
  rounds: UpcomingRound[];
  /** Admin, and teams aren't locked — the Teams tab's own lock gates this the same way. */
  canShuffle: boolean;
  neededTeamRoundNo: number | null;
}) {
  const fetcher = useFetcher();
  // The Teams tab already has its own full-sized "Losovat znovu" button for
  // this exact mutation — showing this one too would mean two separate
  // controls that both redraft teams sitting on screen at once, an easy way
  // to fire two near-simultaneous submits and race the store's delete+insert
  // (which is how a round's teams ended up duplicated before).
  const onTeamsTab = useLocation().pathname.endsWith("/teams");
  if (rounds.length === 0) return null;

  return (
    <section className={styles.roundsWidget}>
      <h2 className={styles.roundsTitle}>Další kola</h2>
      <div className={styles.roundsScroll}>
        <ol className={styles.roundsRow}>
          {rounds.map((round) => {
            // Rounds 1-4 have their format fixed by the finals schedule (so
            // `teamSize` is set from creation); the solo decider and the old
            // warm-up solo rounds never have one — "decided" for them hinges
            // on perspective instead, for the solo decider only.
            const formatDecided =
              round.stage !== "finals" || round.teamSize !== null || round.perspective !== null;
            const decided = round.map !== null && formatDecided;
            const modeLabel =
              round.stage === "finals" ? finalsRoundLabel(round.teamSize, round.perspective) : null;
            // Rounds 1-4 are just team rounds within the finals stage — only
            // the schedule's actual decider (round 5, teamSize null) is "the
            // finale", so that's the only card still labelled that way.
            const isFinalRound = round.stage === "finals" && round.teamSize === null;
            const stageLabel = isFinalRound
              ? "Finále"
              : round.stage === "finals"
                ? `Kolo ${round.roundNo}`
                : `${STAGE_LABELS[round.stage]} · Kolo ${round.roundNo}`;
            const href = decided
              ? round.stage === "finals"
                ? `/t/${tournamentId}/rounds/${round.id}/results`
                : `/t/${tournamentId}/solo`
              : `/t/${tournamentId}/rounds/${round.id}/vote`;
            const canShuffle =
              allowShuffle &&
              !onTeamsTab &&
              !round.played &&
              round.stage === "finals" &&
              round.roundNo === neededTeamRoundNo;

            return (
              <li key={round.id} className={styles.roundCard} data-decided={decided}>
                {canShuffle ? (
                  <fetcher.Form
                    method="post"
                    action={`/t/${tournamentId}/teams`}
                    className={styles.roundShuffleForm}
                  >
                    <input type="hidden" name="intent" value="generate" />
                    <button
                      type="submit"
                      className={styles.roundShuffleButton}
                      disabled={fetcher.state !== "idle"}
                      title={
                        fetcher.data && "error" in fetcher.data
                          ? fetcher.data.error
                          : "Přelosovat týmy"
                      }
                      aria-label="Přelosovat týmy"
                    >
                      <Shuffle size={13} />
                    </button>
                  </fetcher.Form>
                ) : null}
                <Link to={href} className={styles.roundCardLink}>
                  {round.played ? (
                    <span className={styles.roundPlayedBadge}>
                      <Check size={12} /> hotovo
                    </span>
                  ) : null}
                  <span className={styles.roundStage}>{stageLabel}</span>
                  <span className={styles.roundCenter}>
                    {decided ? (
                      <MapThumb map={round.map!} size="lg" />
                    ) : (
                      <span className={styles.roundBigQuestion} aria-hidden="true">
                        ?
                      </span>
                    )}
                  </span>
                  <dl className={styles.roundInfo}>
                    <div className={styles.roundInfoRow}>
                      <dt>Mapa</dt>
                      <dd data-decided={round.map !== null}>{round.map ?? "?"}</dd>
                    </div>
                    {modeLabel ? (
                      <div className={styles.roundInfoRow}>
                        <dt>Mód</dt>
                        <dd data-decided={formatDecided}>{formatDecided ? modeLabel : "?"}</dd>
                      </div>
                    ) : null}
                  </dl>
                  {!decided ? (
                    <span className={styles.roundVoteCta}>Hlasovat →</span>
                  ) : (
                    <span className={styles.roundVoteCta}>Výsledky →</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

export default function TournamentLayout({ loaderData }: Route.ComponentProps) {
  const { tournament, playerCount, upcoming, isAdmin, neededTeamRoundNo } = loaderData;

  return (
    <>
      <header className={styles.header}>
        <h1 className={styles.title}>{tournament.name}</h1>
        <p className={styles.action}>{PHASE_ACTIONS[tournament.phase]}</p>
        <p className={cn("tabular", styles.meta)}>
          {playerCount}/{tournament.maxPlayers} hráčů ·{" "}
          {teamSizeLabel(tournament.squadSize).toLowerCase()}
        </p>

        <div className={styles.trackScroll}>
          <PhaseTrack phase={tournament.phase} />
        </div>

        <UpcomingRounds
          tournamentId={tournament.id}
          rounds={upcoming}
          canShuffle={isAdmin && tournament.settings.teamsConfirmed !== true}
          neededTeamRoundNo={neededTeamRoundNo}
        />
      </header>

      <nav className={styles.tabs}>
        {TABS.map((tab) => (
          <NavLink key={tab.to} to={tab.to} end={tab.end} className={styles.tab}>
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <Outlet />
    </>
  );
}
