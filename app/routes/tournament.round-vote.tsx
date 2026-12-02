import { Lock, ZoomIn } from "lucide-react";
import { Form, Link, data, useFetcher } from "react-router";

import { MapThumb, PrimaryPanel, ProgressMeter } from "~/components/app-ui";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import { loadRoster, loadRoundVoting, requireTournament } from "~/lib/boards.server";
import { withCount } from "~/lib/format";
import { requireAdmin, requireOnboardedUser } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";
import type { Stage } from "~/lib/store/types";
import { useLiveRevalidate } from "~/lib/use-live-revalidate";
import {
  finalsRoundLabel,
  PERSPECTIVES,
  perspectiveLabel,
  PUBG_MAPS,
  type Perspective,
} from "~/lib/tournament";
import { leadingChoice, type VoteCount } from "~/lib/voting";
import { cn } from "~/lib/utils";
import styles from "./tournament.round-vote.module.scss";

import type { Route } from "./+types/tournament.round-vote";

const STAGE_LABELS: Record<Stage, string> = {
  solo: "Sólo",
  finals: "Finále",
};

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    {
      title: loaderData
        ? `Hlasování · Kolo ${loaderData.round.roundNo} · PUBG LAN`
        : "Hlasování · PUBG LAN",
    },
  ];
}

async function requireRound(tournamentId: string, roundId: string) {
  const round = await getStore().getRound(roundId);
  if (!round || round.tournamentId !== tournamentId) {
    throw data("Kolo nenalezeno", { status: 404 });
  }
  return round;
}

/** Every finals round has a fixed format except the solo decider, which votes it like its map. */
function votesPerspective(round: { stage: Stage; teamSize: number | null }): boolean {
  return round.stage === "finals" && round.teamSize === null;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId);
  const round = await requireRound(tournament.id, params.roundId);

  const [roster, voting] = await Promise.all([
    loadRoster(tournament),
    loadRoundVoting(round, user.id),
  ]);

  return {
    tournament,
    round,
    isAdmin: user.isAdmin,
    isRegistered: roster.players.some((p) => p.id === user.id),
    totalPlayers: roster.players.length,
    mapTally: voting.mapTally,
    perspectiveTally: voting.perspectiveTally,
    myMapVote: voting.myMapVote,
    myPerspectiveVote: voting.myPerspectiveVote,
    mapVoters: voting.mapVoters,
    perspectiveVoters: voting.perspectiveVoters,
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const user = await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId);
  const round = await requireRound(tournament.id, params.roundId);
  const form = await request.formData();
  const intent = form.get("intent");
  const store = getStore();

  if (intent === "vote-map" || intent === "vote-perspective") {
    const roster = await loadRoster(tournament);
    if (!roster.players.some((p) => p.id === user.id)) {
      return data({ error: "Hlasovat můžou jen hráči na soupisce tohoto turnaje." }, { status: 400 });
    }

    if (intent === "vote-map") {
      if (round.map !== null) {
        return data({ error: "Mapa už je rozhodnutá." }, { status: 400 });
      }
      const choice = String(form.get("choice") ?? "");
      if (!(PUBG_MAPS as readonly string[]).includes(choice)) {
        return data({ error: "Neznámá mapa." }, { status: 400 });
      }
      await store.upsertRoundVote(round.id, user.id, "map", choice);
      return { ok: true };
    }

    if (!votesPerspective(round)) {
      return data({ error: "V tomhle kole se pohled nehlasuje." }, { status: 400 });
    }
    if (round.perspective !== null) {
      return data({ error: "Pohled už je rozhodnutý." }, { status: 400 });
    }
    const choice = String(form.get("choice") ?? "");
    if (!(PERSPECTIVES as readonly string[]).includes(choice)) {
      return data({ error: "Neznámý pohled." }, { status: 400 });
    }
    await store.upsertRoundVote(round.id, user.id, "perspective", choice);
    return { ok: true };
  }

  if (intent === "close-voting") {
    await requireAdmin(request);
    const voting = await loadRoundVoting(round, user.id);
    const patch: Partial<Pick<typeof round, "map" | "perspective">> = {};

    if (round.map === null) {
      const winner = leadingChoice(voting.mapTally);
      if (!winner) return data({ error: "Na mapu zatím nikdo nehlasoval." }, { status: 400 });
      patch.map = winner;
    }
    if (votesPerspective(round) && round.perspective === null) {
      const winner = leadingChoice(voting.perspectiveTally);
      if (!winner) return data({ error: "Na pohled zatím nikdo nehlasoval." }, { status: 400 });
      patch.perspective = winner as Perspective;
    }
    if (Object.keys(patch).length === 0) {
      return data({ error: "Tohle kolo je už kompletně rozhodnuté." }, { status: 400 });
    }

    await store.updateRound(round.id, patch);
    return { notice: "Hlasování uzavřeno — kolo je nastavené." };
  }

  return data({ error: "Neznámá akce." }, { status: 400 });
}

function countFor(tally: VoteCount[], choice: string): number {
  return tally.find((t) => t.choice === choice)?.count ?? 0;
}

/** A magnifier button that opens the map's artwork at full size. */
function MapZoom({ map }: { map: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="secondary"
          size="icon-sm"
          className={styles.zoomButton}
          aria-label={`Zvětšit mapu ${map}`}
          title="Zvětšit mapu"
        >
          <ZoomIn />
        </Button>
      </DialogTrigger>
      <DialogContent className={styles.zoomDialog}>
        <DialogHeader>
          <DialogTitle>{map}</DialogTitle>
        </DialogHeader>
        <MapThumb map={map} size="full" />
      </DialogContent>
    </Dialog>
  );
}

function MapOption({
  map,
  count,
  isMine,
  disabled,
}: {
  map: string;
  count: number;
  isMine: boolean;
  disabled: boolean;
}) {
  const fetcher = useFetcher<typeof action>();
  const pending = fetcher.formData?.get("choice") === map;
  const pressed = pending || (fetcher.state === "idle" && isMine);
  const error = fetcher.data && "error" in fetcher.data ? fetcher.data.error : null;

  return (
    <fetcher.Form method="post" className={styles.mapOptionForm}>
      <input type="hidden" name="intent" value="vote-map" />
      <button
        type="submit"
        name="choice"
        value={map}
        disabled={disabled}
        aria-pressed={pressed}
        className={styles.mapOption}
      >
        <MapThumb map={map} size="xl" />
        <span className={styles.mapOptionName}>{map}</span>
        <span className={cn("tabular", styles.voteCount)}>
          {withCount(count, "hlas", "hlasy", "hlasů")}
        </span>
      </button>
      {/* A sibling of the vote button, not inside it — buttons can't nest. */}
      <MapZoom map={map} />
      {error ? <p className={styles.optionError}>{error}</p> : null}
    </fetcher.Form>
  );
}

function PerspectiveOption({
  perspective,
  count,
  isMine,
  disabled,
}: {
  perspective: Perspective;
  count: number;
  isMine: boolean;
  disabled: boolean;
}) {
  const fetcher = useFetcher<typeof action>();
  const pending = fetcher.formData?.get("choice") === perspective;
  const pressed = pending || (fetcher.state === "idle" && isMine);
  const error = fetcher.data && "error" in fetcher.data ? fetcher.data.error : null;

  return (
    <fetcher.Form method="post">
      <input type="hidden" name="intent" value="vote-perspective" />
      <button
        type="submit"
        name="choice"
        value={perspective}
        disabled={disabled}
        aria-pressed={pressed}
        className={styles.modeOption}
      >
        <span className={styles.modeOptionName}>{perspectiveLabel(perspective)}</span>
        <span className={cn("tabular", styles.voteCount)}>
          {withCount(count, "hlas", "hlasy", "hlasů")}
        </span>
      </button>
      {error ? <p className={styles.optionError}>{error}</p> : null}
    </fetcher.Form>
  );
}

export default function RoundVote({ loaderData, actionData }: Route.ComponentProps) {
  const {
    tournament,
    round,
    isAdmin,
    isRegistered,
    totalPlayers,
    mapTally,
    perspectiveTally,
    myMapVote,
    myPerspectiveVote,
    mapVoters,
    perspectiveVoters,
  } = loaderData;
  const error = actionData && "error" in actionData ? actionData.error : null;
  const notice = actionData && "notice" in actionData ? actionData.notice : null;

  const mapOpen = round.map === null;
  const perspectiveVotable = votesPerspective(round);
  const perspectiveOpen = perspectiveVotable && round.perspective === null;
  const allDecided = !mapOpen && !perspectiveOpen;
  // Poll while anything is still being voted on, so tallies, the "Hlasovalo"
  // meter, and the admin closing the vote all show up without a reload.
  useLiveRevalidate(!allDecided);
  const backTo = round.stage === "solo" ? "solo" : "finals";
  const fixedFormat =
    round.stage === "finals" && !perspectiveVotable
      ? finalsRoundLabel(round.teamSize, round.perspective)
      : null;

  return (
    <div className={styles.stack}>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {notice ? (
        <Alert>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <PrimaryPanel
        title={`Hlasování — ${STAGE_LABELS[round.stage]} kolo ${round.roundNo}`}
        description={
          allDecided
            ? "Tohle kolo je už kompletně nastavené."
            : perspectiveOpen
              ? "Hlasuj pro mapu a pohled. Nejvíc hlasů vyhrává, remízu rozhoduje abecední pořadí."
              : "Hlasuj pro mapu. Nejvíc hlasů vyhrává, remízu rozhoduje abecední pořadí."
        }
      />

      {!isRegistered ? (
        <Alert>
          <AlertDescription>
            Hlasovat můžou jen hráči na soupisce tohoto turnaje.
          </AlertDescription>
        </Alert>
      ) : null}

      {fixedFormat ? (
        <Alert>
          <AlertDescription>Formát kola je daný rozpisem: {fixedFormat}.</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Mapa</CardTitle>
          <CardDescription>
            {mapOpen ? "Hlasuj pro mapu, kterou chceš hrát." : `Rozhodnuto: ${round.map}`}
          </CardDescription>
        </CardHeader>
        <CardContent className={styles.cardContent}>
          {mapOpen ? (
            <>
              <ProgressMeter
                label="Hlasovalo"
                done={mapVoters}
                total={totalPlayers}
                sub={
                  mapVoters >= totalPlayers && totalPlayers > 0
                    ? "Všichni hlasovali."
                    : `Čeká se na ${withCount(Math.max(0, totalPlayers - mapVoters), "hráče", "hráče", "hráčů")}.`
                }
              />
              <div className={styles.mapGrid}>
                {PUBG_MAPS.map((map) => (
                  <MapOption
                    key={map}
                    map={map}
                    count={countFor(mapTally, map)}
                    isMine={myMapVote === map}
                    disabled={!isRegistered}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className={styles.decided}>
              <div className={styles.mapOptionForm}>
                <MapThumb map={round.map!} size="xl" />
                <MapZoom map={round.map!} />
              </div>
              <span className={styles.decidedLabel}>{round.map}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {perspectiveVotable ? (
        <Card>
          <CardHeader>
            <CardTitle>Pohled</CardTitle>
            <CardDescription>
              {perspectiveOpen
                ? "Hlasuj pro FPP, nebo TPP."
                : `Rozhodnuto: ${perspectiveLabel(round.perspective!)}`}
            </CardDescription>
          </CardHeader>
          <CardContent className={styles.cardContent}>
            {perspectiveOpen ? (
              <>
                <ProgressMeter
                  label="Hlasovalo"
                  done={perspectiveVoters}
                  total={totalPlayers}
                  sub={
                    perspectiveVoters >= totalPlayers && totalPlayers > 0
                      ? "Všichni hlasovali."
                      : `Čeká se na ${withCount(Math.max(0, totalPlayers - perspectiveVoters), "hráče", "hráče", "hráčů")}.`
                  }
                />
                <div className={styles.modeGrid}>
                  {PERSPECTIVES.map((perspective) => (
                    <PerspectiveOption
                      key={perspective}
                      perspective={perspective}
                      count={countFor(perspectiveTally, perspective)}
                      isMine={myPerspectiveVote === perspective}
                      disabled={!isRegistered}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className={styles.decided}>
                <span className={styles.decidedLabel}>{perspectiveLabel(round.perspective!)}</span>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      <div className={styles.actions}>
        {isAdmin && (mapOpen || perspectiveOpen) ? (
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary" size="lg">
                <Lock /> Uzavřít hlasování
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Uzavřít hlasování?</DialogTitle>
                <DialogDescription>
                  Nastaví se vítězná možnost (nejvíc hlasů) pro{" "}
                  {mapOpen && perspectiveOpen ? "mapu i pohled" : mapOpen ? "mapu" : "pohled"}.
                  Dál už se hlasovat nedá.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="ghost">Zrušit</Button>
                </DialogClose>
                <Form method="post">
                  <input type="hidden" name="intent" value="close-voting" />
                  <Button type="submit">Uzavřít hlasování</Button>
                </Form>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        ) : null}

        <Button asChild size="lg" variant="outline">
          <Link to={`/t/${tournament.id}/${backTo}`}>
            Zpět na {STAGE_LABELS[round.stage].toLowerCase()} kola
          </Link>
        </Button>
      </div>
    </div>
  );
}
