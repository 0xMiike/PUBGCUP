import { Check, FastForward } from "lucide-react";
import { Form, Link, data, useFetcher } from "react-router";

import {
  EmptyState,
  PlayerAvatar,
  PrimaryPanel,
  ProgressMeter,
} from "~/components/app-ui";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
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
import { loadRoster, loadSkill, requireTournament } from "~/lib/boards.server";
import { withCount } from "~/lib/format";
import { isRatingOpen } from "~/lib/phases";
import { parseRank, RANKS } from "~/lib/skill";
import { requireAdmin, requireOnboardedUser } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";
import { useLiveRevalidate } from "~/lib/use-live-revalidate";
import { cn } from "~/lib/utils";
import styles from "./tournament.rank.module.scss";

import type { Route } from "./+types/tournament.rank";

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId);

  const roster = await loadRoster(tournament);
  const [ratings, skill] = await Promise.all([
    getStore().listRatings(tournament.id),
    loadSkill(tournament, roster),
  ]);

  const myVotes = new Map(
    ratings.filter((r) => r.raterId === user.id).map((r) => [r.rateeId, r.score]),
  );
  // You never rate yourself.
  const others = roster.players.filter((p) => p.id !== user.id);

  return {
    open: isRatingOpen(tournament.phase),
    phase: tournament.phase,
    isAdmin: user.isAdmin,
    isRegistered: roster.players.some((p) => p.id === user.id),
    rateable: others.map((p) => ({
      id: p.id,
      name: p.displayName,
      avatarUrl: p.avatarUrl,
      myScore: myVotes.get(p.id) ?? null,
    })),
    myRatedCount: others.filter((p) => myVotes.has(p.id)).length,
    ratersDone: skill.ratersDone,
    totalRaters: skill.totalRaters,
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const user = await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId);
  const form = await request.formData();
  const intent = form.get("intent");

  if (intent === "end-rating") {
    await requireAdmin(request);
    if (!isRatingOpen(tournament.phase)) {
      return data({ error: "Hodnocení už neběží." }, { status: 400 });
    }
    await getStore().updateTournament(tournament.id, { phase: "teams" });
    return { notice: "Hodnocení ukončeno — můžeš losovat týmy." };
  }

  if (!isRatingOpen(tournament.phase)) {
    return data({ error: "Hodnocení je uzavřené." }, { status: 400 });
  }

  const rateeId = String(form.get("rateeId") ?? "");
  const score = parseRank(form.get("score"));

  if (score === null) {
    return data({ error: "Neplatné hodnocení." }, { status: 400 });
  }
  if (rateeId === user.id) {
    return data({ error: "Sám sebe hodnotit nemůžeš." }, { status: 400 });
  }

  const roster = await loadRoster(tournament);
  const bothRegistered =
    roster.players.some((p) => p.id === user.id) &&
    roster.players.some((p) => p.id === rateeId);
  if (!bothRegistered) {
    return data({ error: "Oba hráči musí být na soupisce." }, { status: 400 });
  }

  await getStore().upsertRating(tournament.id, user.id, rateeId, score);
  return { ok: true };
}

function RatingRow({
  player,
  disabled,
}: {
  player: {
    id: string;
    name: string;
    avatarUrl: string | null;
    myScore: number | null;
  };
  disabled: boolean;
}) {
  const fetcher = useFetcher<typeof action>();

  // Show the in-flight choice immediately rather than waiting for the round trip.
  const pending = fetcher.formData?.get("score");
  const value = pending !== null && pending !== undefined ? Number(pending) : player.myScore;
  const failed = fetcher.data && "error" in fetcher.data ? fetcher.data.error : null;

  return (
    <li className={styles.row}>
      <div className={styles.rowHead}>
        <PlayerAvatar name={player.name} src={player.avatarUrl} />
        <span className={styles.rowName}>{player.name}</span>
        {value !== null ? (
          <span className={styles.done}>
            <Check size={16} /> hotovo
          </span>
        ) : null}
      </div>

      <fetcher.Form method="post" className={styles.scoreForm}>
        <input type="hidden" name="rateeId" value={player.id} />
        <div role="group" aria-label={`Ohodnotit hráče ${player.name}`} className={styles.scoreGrid}>
          {RANKS.map((r) => (
            <button
              key={r.value}
              type="submit"
              name="score"
              value={r.value}
              disabled={disabled}
              aria-pressed={value === r.value}
              title={r.blurb}
              className={styles.scoreButton}
            >
              <span className={cn("tabular", styles.scoreValue)}>{r.value}</span>
              <span className={styles.scoreLabel}>{r.label}</span>
            </button>
          ))}
        </div>
      </fetcher.Form>

      {failed ? <p className={styles.rowError}>{failed}</p> : null}
    </li>
  );
}

export default function TournamentRank({ loaderData, actionData }: Route.ComponentProps) {
  const {
    open,
    isAdmin,
    isRegistered,
    rateable,
    myRatedCount,
    ratersDone,
    totalRaters,
  } = loaderData;
  const error = actionData && "error" in actionData ? actionData.error : null;
  const myDone = rateable.length > 0 && myRatedCount >= rateable.length;
  // Poll while rating runs, so the lobby-wide progress (and the admin's
  // "everyone's done" cue) updates as other players finish.
  useLiveRevalidate(open);

  return (
    <div className={styles.stack}>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {!open ? (
        <Alert>
          <AlertDescription>
            Hodnocení je uzavřené.{" "}
            <Link to="../teams" className={styles.link}>
              Podívej se na týmy
            </Link>
            .
          </AlertDescription>
        </Alert>
      ) : null}

      <PrimaryPanel
        tone={open && !myDone ? "accent" : "default"}
        title={myDone ? "Ohodnotil jsi všechny" : "Ohodnoť ostatní hráče"}
        description={
          myDone
            ? "Počkej, než dohodnotí ostatní. Svoje známky můžeš do uzavření ještě měnit."
            : "U každého hráče vyber 1 až 5 podle toho, jak dobrý podle tebe je. Nikdo nevidí, kdo mu co dal."
        }
      >
        <div className={styles.panelBody}>
          <ProgressMeter
            label="Hotovo z celého lobby"
            done={ratersDone}
            total={totalRaters}
            sub={
              ratersDone >= totalRaters
                ? "Všichni dohodnotili — můžete losovat týmy."
                : `Čeká se na ${withCount(totalRaters - ratersDone, "hráče", "hráče", "hráčů")}.`
            }
          />

          {rateable.length > 0 ? (
            <ProgressMeter
              label="Tvoje hodnocení"
              done={myRatedCount}
              total={rateable.length}
            />
          ) : null}

          {isAdmin && open ? (
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="secondary" size="lg">
                  <FastForward /> Ukončit hodnocení předčasně
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Ukončit hodnocení?</DialogTitle>
                  <DialogDescription>
                    {ratersDone >= totalRaters
                      ? "Všichni jsou hotoví — můžeš rovnou losovat týmy."
                      : `Zatím dohodnotilo ${ratersDone} z ${totalRaters} hráčů. Skill score se spočítá z toho, co je odevzdané — kdo nemá žádné hlasy, počítá se jen podle vlastního hodnocení.`}
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="ghost">Zrušit</Button>
                  </DialogClose>
                  <Form method="post">
                    <Button type="submit" name="intent" value="end-rating">
                      Ukončit a losovat
                    </Button>
                  </Form>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : null}
        </div>
      </PrimaryPanel>

      {!isRegistered ? (
        <Alert>
          <AlertDescription>Nejsi na téhle soupisce, takže nehlasuješ.</AlertDescription>
        </Alert>
      ) : rateable.length === 0 ? (
        <EmptyState title="Není koho hodnotit">V lobby zatím nikdo další není.</EmptyState>
      ) : (
        <ul className={styles.grid}>
          {rateable.map((player) => (
            <RatingRow key={player.id} player={player} disabled={!open} />
          ))}
        </ul>
      )}
    </div>
  );
}
