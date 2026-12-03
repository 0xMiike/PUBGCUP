import { useEffect, useRef } from "react";
import { Lock } from "lucide-react";
import { Link, useFetcher } from "react-router";

import { MapThumb, PlayerChip, ProgressMeter, RankCell } from "~/components/app-ui";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { withCount } from "~/lib/format";
import { useT } from "~/lib/i18n";
import { PERSPECTIVES, perspectiveLabel, PUBG_MAPS } from "~/lib/tournament";
import { useActionToast } from "~/lib/use-action-toast";
import { cn } from "~/lib/utils";
import type { RoundPopupData } from "~/routes/tournament.round-popup";
import styles from "./round-popup.module.scss";

const POLL_MS = 3000;

type Voting = RoundPopupData["voting"];

function countFor(tally: Voting["mapTally"], choice: string): number {
  return tally.find((t) => t.choice === choice)?.count ?? 0;
}

/**
 * A finals round in a popup, opened from its card in the tournament header.
 *
 * While the map (or the solo decider's perspective) is still open it shows
 * the vote; it polls while open, so the moment the vote is decided — by the
 * admin closing it here or anywhere else — the same popup flips to the map
 * and the round's teams (or results) without anyone clicking the card again.
 */
export function RoundPopup({
  tournamentId,
  roundId,
  onClose,
}: {
  tournamentId: string;
  roundId: string;
  onClose: () => void;
}) {
  const t = useT();
  const popupUrl = `/t/${tournamentId}/rounds/${roundId}/popup`;
  const voteUrl = `/t/${tournamentId}/rounds/${roundId}/vote`;

  const loader = useFetcher<RoundPopupData>();
  const vote = useFetcher<{ ok?: boolean; error?: string; notice?: string }>();
  // Fetcher objects change identity every render; effects reach them through a ref.
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    loaderRef.current.load(popupUrl);
  }, [popupUrl]);

  // Reload as soon as a vote or the admin's close lands, so the tally — or
  // the flip to the decided view — shows right away rather than on the next poll.
  const voteState = vote.state;
  const prevVoteState = useRef(voteState);
  useEffect(() => {
    if (prevVoteState.current !== "idle" && voteState === "idle") {
      loaderRef.current.load(popupUrl);
    }
    prevVoteState.current = voteState;
  }, [voteState, popupUrl]);

  const popup = loader.data;
  const voting = popup?.round.pending ?? true;
  useEffect(() => {
    if (!voting) return;
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (loaderRef.current.state !== "idle") return;
      loaderRef.current.load(popupUrl);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [voting, popupUrl]);

  const submit = (intent: string, choice?: string) =>
    vote.submit(choice ? { intent, choice } : { intent }, { method: "post", action: voteUrl });
  const pendingChoice = vote.formData?.get("choice");
  useActionToast(vote.data);

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className={styles.dialog}>
        {!popup ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("Načítám kolo…")}</DialogTitle>
            </DialogHeader>
            <div className={styles.loading} />
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className={styles.title}>
                {popup.round.isSolo ? t("Finále") : t("Kolo {n}", { n: popup.round.roundNo })}
                <span className={styles.titleMeta}>{popup.round.formatLabel}</span>
              </DialogTitle>
              <DialogDescription>
                {popup.round.pending
                  ? t("Hlasuj. Nejvíc hlasů vyhrává, remízu rozhoduje abecední pořadí.")
                  : popup.round.played
                    ? t("Odehráno na mapě {map}.", { map: popup.round.map ?? "" })
                    : t("Hraje se na mapě {map}.", { map: popup.round.map ?? "" })}
              </DialogDescription>
            </DialogHeader>

            {popup.round.pending ? (
              <VoteView
                popup={popup}
                pendingChoice={typeof pendingChoice === "string" ? pendingChoice : null}
                busy={vote.state !== "idle"}
                onVote={submit}
              />
            ) : (
              <DecidedView popup={popup} />
            )}

            <div className={styles.footer}>
              <Link
                to={`/t/${tournamentId}/rounds/${roundId}/results`}
                className={styles.detailLink}
                onClick={onClose}
              >
                {t("Detail kola →")}
              </Link>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function VoteView({
  popup,
  pendingChoice,
  busy,
  onVote,
}: {
  popup: RoundPopupData;
  pendingChoice: string | null;
  busy: boolean;
  onVote: (intent: string, choice?: string) => void;
}) {
  const t = useT();
  const { round, voting, totalPlayers, isRegistered, isAdmin } = popup;
  const mapOpen = round.map === null;
  const perspectiveOpen = round.votesPerspective && round.perspective === null;

  return (
    <div className={styles.body}>
      {!isRegistered ? (
        <p className={styles.note}>{t("Hlasovat můžou jen hráči na soupisce tohoto turnaje.")}</p>
      ) : null}

      {mapOpen ? (
        <section className={styles.section}>
          <ProgressMeter
            label={t("Hlasovalo pro mapu")}
            done={voting.mapVoters}
            total={totalPlayers}
            sub={
              voting.mapVoters >= totalPlayers && totalPlayers > 0
                ? t("Všichni hlasovali.")
                : t("Čeká se na {who}.", {
                    who: withCount(Math.max(0, totalPlayers - voting.mapVoters), t("hráče"), t("hráče"), t("hráčů")),
                  })
            }
          />
          <div className={styles.mapGrid}>
            {PUBG_MAPS.map((map) => {
              const pressed = pendingChoice !== null ? pendingChoice === map : voting.myMapVote === map;
              return (
                <button
                  key={map}
                  type="button"
                  disabled={!isRegistered || busy}
                  aria-pressed={pressed}
                  onClick={() => onVote("vote-map", map)}
                  className={styles.option}
                >
                  <MapThumb map={map} size="lg" />
                  <span className={styles.optionName}>{map}</span>
                  <span className={cn("tabular", styles.optionCount)}>
                    {withCount(countFor(voting.mapTally, map), t("hlas"), t("hlasy"), t("hlasů"))}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <div className={styles.decidedMapInline}>
          <MapThumb map={round.map!} size="lg" />
          <span>
            {t("Mapa")}: <strong>{round.map}</strong>
          </span>
        </div>
      )}

      {perspectiveOpen ? (
        <section className={styles.section}>
          <ProgressMeter
            label={t("Hlasovalo pro pohled")}
            done={voting.perspectiveVoters}
            total={totalPlayers}
          />
          <div className={styles.modeGrid}>
            {PERSPECTIVES.map((perspective) => {
              const pressed =
                pendingChoice !== null
                  ? pendingChoice === perspective
                  : voting.myPerspectiveVote === perspective;
              return (
                <button
                  key={perspective}
                  type="button"
                  disabled={!isRegistered || busy}
                  aria-pressed={pressed}
                  onClick={() => onVote("vote-perspective", perspective)}
                  className={styles.option}
                >
                  <span className={styles.optionName}>{perspectiveLabel(perspective)}</span>
                  <span className={cn("tabular", styles.optionCount)}>
                    {withCount(
                      countFor(voting.perspectiveTally, perspective),
                      t("hlas"),
                      t("hlasy"),
                      t("hlasů"),
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {isAdmin ? (
        <Button
          variant="secondary"
          size="lg"
          disabled={busy}
          onClick={() => {
            if (confirm(t("Uzavřít hlasování? Nastaví se možnost s nejvíc hlasy."))) {
              onVote("close-voting");
            }
          }}
        >
          <Lock /> {t("Uzavřít hlasování")}
        </Button>
      ) : null}
    </div>
  );
}

function DecidedView({ popup }: { popup: RoundPopupData }) {
  const t = useT();
  const { round, rows } = popup;
  const results = rows
    .filter((r) => r.placement !== null)
    .sort((a, b) => a.placement! - b.placement!);

  return (
    <div className={styles.body}>
      <div className={styles.hero}>
        <MapThumb map={round.map!} size="full" className={styles.heroMap} />
        <span className={styles.heroName}>{round.map}</span>
      </div>

      {results.length > 0 ? (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>{t("Výsledky")}</h3>
          <ol className={styles.resultList}>
            {results.map((row) => (
              <li key={row.key} className={styles.resultRow}>
                <RankCell rank={row.placement!} />
                <span className={styles.rowInfo}>
                  {row.title ? (
                    <>
                      <span className={styles.rowTitle}>{t(row.title ?? "")}</span>
                      <span className={styles.rowNames}>{row.names}</span>
                    </>
                  ) : (
                    <PlayerChip name={row.names} avatarUrl={row.avatarUrl} size="sm" />
                  )}
                </span>
                <span className={cn("tabular", styles.rowKills)}>{t("{n} zabití", { n: row.kills })}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : round.isSolo ? (
        <p className={styles.note}>{t("Sólo kolo — každý hraje sám za sebe.")}</p>
      ) : rows.length > 0 ? (
        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>{t("Týmy")}</h3>
          <div className={styles.teamGrid}>
            {rows.map((row) => (
              <div key={row.key} className={styles.teamCard}>
                <span className={styles.rowTitle}>{t(row.title ?? "")}</span>
                <span className={styles.rowNames}>{row.names}</span>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <p className={styles.note}>{t("Týmy se vylosují, až bude kolo na řadě.")}</p>
      )}
    </div>
  );
}
