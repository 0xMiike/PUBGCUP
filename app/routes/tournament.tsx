import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Shuffle } from "lucide-react";
import { NavLink, Link, Outlet, useFetcher, useLocation } from "react-router";

import { MapThumb, PhaseTrack } from "~/components/app-ui";
import { useT } from "~/lib/i18n";
import { RoundPopup } from "~/components/round-popup";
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

type Tab = { to: string; label: string; end: boolean };

const TABS: Tab[] = [
  { to: "scoreboard", label: "Žebříček", end: false },
  { to: "teams", label: "Týmy", end: false },
  { to: "finals", label: "Přehled", end: false },
];

/**
 * The "click the card and vote" bubble. Rendered into <body> and positioned
 * absolutely over the card it points at, so it floats above everything —
 * never part of the header box, never clipped by it, and never taking space.
 * Follows the card when the row scrolls sideways or the window resizes.
 */
function VoteHint({ anchor, scrollEl }: { anchor: HTMLElement | null; scrollEl: HTMLElement | null }) {
  const t = useT();
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);

  useEffect(() => {
    if (!anchor) return;
    const update = () => {
      const rect = anchor.getBoundingClientRect();
      setPos({
        top: rect.top + window.scrollY,
        left: rect.left + window.scrollX,
        width: rect.width,
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(anchor);
    observer.observe(document.body);
    window.addEventListener("resize", update);
    scrollEl?.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      scrollEl?.removeEventListener("scroll", update);
    };
  }, [anchor, scrollEl]);

  if (!pos) return null;
  return createPortal(
    <div
      className={styles.voteHintAnchor}
      style={{ top: pos.top, left: pos.left, width: pos.width }}
    >
      <span className={styles.voteHint} role="note">
        {t("Klikni na kartu a hlasuj o mapě a pohledu")}
      </span>
    </div>,
    document.body,
  );
}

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
  currentRoundId,
}: {
  tournamentId: string;
  rounds: UpcomingRound[];
  /** Admin, and teams aren't locked — the Teams tab's own lock gates this the same way. */
  canShuffle: boolean;
  neededTeamRoundNo: number | null;
  /** The finals round being played right now — highlighted. */
  currentRoundId: string | null;
}) {
  const t = useT();
  const fetcher = useFetcher();
  // The Teams tab already has its own full-sized "Losovat znovu" button for
  // this exact mutation — showing this one too would mean two separate
  // controls that both redraft teams sitting on screen at once, an easy way
  // to fire two near-simultaneous submits and race the store's delete+insert
  // (which is how a round's teams ended up duplicated before).
  const onTeamsTab = useLocation().pathname.endsWith("/teams");
  // Finals rounds open in a popup (vote, then map + teams) instead of
  // navigating away; the link stays a real link for new-tab clicks.
  const [openRoundId, setOpenRoundId] = useState<string | null>(null);
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);
  const [hintAnchor, setHintAnchor] = useState<HTMLElement | null>(null);
  if (rounds.length === 0) return null;

  // A hint bubble over the first finals round still waiting on its vote, so
  // nobody misses that the cards are clickable.
  const hintRoundId =
    rounds
      .filter((r) => r.stage === "finals" && !r.played && (r.map === null || r.perspective === null))
      .sort((a, b) => a.roundNo - b.roundNo)[0]?.id ?? null;

  return (
    <section className={styles.roundsWidget}>
      <div className={styles.roundsScroll} ref={setScrollEl}>
        <ol className={styles.roundsRow}>
          {rounds.map((round) => {
            // Team size is fixed by the finals schedule; FPP/TPP is voted in
            // every finals round. Old warm-up solo rounds have no format at all.
            const formatDecided = round.stage !== "finals" || round.perspective !== null;
            const decided = round.map !== null && formatDecided;
            const modeLabel =
              round.stage === "finals" ? finalsRoundLabel(round.teamSize, round.perspective) : null;
            // Rounds 1-4 are just team rounds within the finals stage — only
            // the schedule's actual decider (round 5, teamSize null) is "the
            // finale", so that's the only card still labelled that way.
            const isFinalRound = round.stage === "finals" && round.teamSize === null;
            const stageLabel = isFinalRound
              ? t("Finále")
              : round.stage === "finals"
                ? t("Kolo {n}", { n: round.roundNo })
                : `${t(STAGE_LABELS[round.stage])} · ${t("Kolo {n}", { n: round.roundNo })}`;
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
              <li
                key={round.id}
                className={styles.roundCard}
                data-decided={decided}
                data-current={round.id === currentRoundId}
                ref={round.id === hintRoundId ? setHintAnchor : undefined}
              >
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
                          : t("Přelosovat týmy")
                      }
                      aria-label={t("Přelosovat týmy")}
                    >
                      <Shuffle size={13} />
                    </button>
                  </fetcher.Form>
                ) : null}
                <Link
                  to={href}
                  className={styles.roundCardLink}
                  onClick={(event) => {
                    if (round.stage !== "finals") return;
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                    event.preventDefault();
                    setOpenRoundId(round.id);
                  }}
                >
                  {round.played ? (
                    <span className={styles.roundPlayedBadge} title={t("Odehráno")} aria-label={t("Odehráno")}>
                      <Check size={12} />
                    </span>
                  ) : round.id === currentRoundId ? (
                    <span className={styles.liveDot} title={t("Hraje se")} aria-label={t("Hraje se")} />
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
                      <dt>{t("Mapa")}</dt>
                      <dd data-decided={round.map !== null}>{round.map ?? "?"}</dd>
                    </div>
                    {modeLabel ? (
                      <div className={styles.roundInfoRow}>
                        <dt>{t("Mód")}</dt>
                        <dd data-decided={formatDecided}>{formatDecided ? modeLabel : `${modeLabel} · ?`}</dd>
                      </div>
                    ) : null}
                  </dl>
                  {!decided ? (
                    <span className={styles.roundVoteCta}>{t("Hlasovat →")}</span>
                  ) : (
                    <span className={styles.roundVoteCta}>{t("Výsledky →")}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
      {hintRoundId ? <VoteHint anchor={hintAnchor} scrollEl={scrollEl} /> : null}
      {openRoundId ? (
        <RoundPopup
          tournamentId={tournamentId}
          roundId={openRoundId}
          onClose={() => setOpenRoundId(null)}
        />
      ) : null}
    </section>
  );
}

export default function TournamentLayout({ loaderData }: Route.ComponentProps) {
  const { tournament, playerCount, upcoming, isAdmin, neededTeamRoundNo } = loaderData;
  const t = useT();
  // Once the team rounds are underway, the lowest unplayed finals round is
  // the one being played right now.
  const currentRoundId =
    tournament.phase === "teams" || tournament.phase === "finals"
      ? (upcoming
          .filter((r) => r.stage === "finals" && !r.played)
          .sort((a, b) => a.roundNo - b.roundNo)[0]?.id ?? null)
      : null;

  // Lobby (join button + roster), then skill rating, each on its own. The
  // tournament overview (header, rounds, tabs) appears once rating ends.
  if (tournament.phase === "registration" || tournament.phase === "ranking") {
    return <Outlet />;
  }

  return (
    <>
      <header className={styles.header}>
        {/* Title on the left, the phase timeline running down beside it. */}
        <div className={styles.headerTop}>
          <div className={styles.headerIntro}>
            <h1 className={styles.heading}>{t("Přehled turnaje")}</h1>
            <p className={styles.title}>{tournament.name}</p>
            <p className={styles.action}>{t(PHASE_ACTIONS[tournament.phase])}</p>
            <p className={cn("tabular", styles.meta)}>
              {t("{n}/{max} hráčů", { n: playerCount, max: tournament.maxPlayers })} ·{" "}
              {teamSizeLabel(tournament.squadSize).toLowerCase()}
            </p>
          </div>
          <div className={styles.headerTimeline} aria-label={t("Fáze turnaje")}>
            <PhaseTrack phase={tournament.phase} orientation="vertical" />
          </div>
        </div>

        <UpcomingRounds
          tournamentId={tournament.id}
          rounds={upcoming}
          canShuffle={isAdmin && tournament.settings.teamsConfirmed !== true}
          neededTeamRoundNo={neededTeamRoundNo}
          currentRoundId={currentRoundId}
        />
      </header>

      <nav className={styles.tabs}>
        {TABS.map((tab) => (
          <NavLink key={tab.to} to={tab.to} end={tab.end} className={styles.tab}>
            {t(tab.label)}
          </NavLink>
        ))}
      </nav>

      <Outlet />
    </>
  );
}
