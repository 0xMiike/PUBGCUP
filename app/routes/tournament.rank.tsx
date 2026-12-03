import { Check, FastForward } from "lucide-react";
import { Form, data, redirect, useFetcher } from "react-router";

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
import { useT } from "~/lib/i18n";
import { isRatingOpen } from "~/lib/phases";
import { parseRank, RANKS } from "~/lib/skill";
import { requireAdmin, requireOnboardedUser } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";
import { useLiveRevalidate } from "~/lib/use-live-revalidate";
import { cn } from "~/lib/utils";
import { useActionToast } from "~/lib/use-action-toast";
import styles from "./tournament.rank.module.scss";

import type { Route } from "./+types/tournament.rank";

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId);
  // Rating is a one-off step: once it's over, this page hands everyone on to
  // the Týmy tab (players still here get moved by the live poll).
  if (!isRatingOpen(tournament.phase)) throw redirect(`/t/${tournament.id}/teams`);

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
    throw redirect(`/t/${tournament.id}/teams`);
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

  // The last grade from the last player ends rating by itself — no waiting
  // on the admin. Everyone still on this page is moved on to the overview by
  // the live poll (this page's loader redirects once rating is over).
  const skill = await loadSkill(tournament, roster);
  if (skill.totalRaters >= 2 && skill.ratersDone >= skill.totalRaters) {
    await getStore().updateTournament(tournament.id, { phase: "teams" });
    throw redirect(`/t/${tournament.id}/teams`);
  }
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
  const t = useT();
  const fetcher = useFetcher<typeof action>();

  // Show the in-flight choice immediately rather than waiting for the round trip.
  const pending = fetcher.formData?.get("score");
  const value = pending !== null && pending !== undefined ? Number(pending) : player.myScore;
  useActionToast(fetcher.data);

  return (
    <li className={styles.row}>
      <div className={styles.rowHead}>
        <PlayerAvatar name={player.name} src={player.avatarUrl} />
        <span className={styles.rowName}>{player.name}</span>
        {value !== null ? (
          <span className={styles.done}>
            <Check size={16} /> {t("hotovo")}
          </span>
        ) : null}
      </div>

      <fetcher.Form method="post" className={styles.scoreForm}>
        <input type="hidden" name="rateeId" value={player.id} />
        <div role="group" aria-label={t("Ohodnotit hráče {name}", { name: player.name })} className={styles.scoreGrid}>
          {RANKS.map((r) => (
            <button
              key={r.value}
              type="submit"
              name="score"
              value={r.value}
              disabled={disabled}
              aria-pressed={value === r.value}
              title={t(r.blurb)}
              className={styles.scoreButton}
            >
              <span className={cn("tabular", styles.scoreValue)}>{r.value}</span>
              <span className={styles.scoreLabel}>{t(r.label)}</span>
            </button>
          ))}
        </div>
      </fetcher.Form>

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
  useActionToast(actionData);
  const t = useT();
  const myDone = rateable.length > 0 && myRatedCount >= rateable.length;
  // Poll while rating runs, so the lobby-wide progress (and the admin's
  // "everyone's done" cue) updates as other players finish.
  useLiveRevalidate(open);

  return (
    <div className={styles.stack}>

      <PrimaryPanel
        tone={open && !myDone ? "accent" : "default"}
        title={myDone ? t("Ohodnotil jsi všechny") : t("Ohodnoť ostatní hráče")}
        description={
          myDone
            ? t("Počkej, než dohodnotí ostatní. Svoje známky můžeš do uzavření ještě měnit.")
            : t("U každého hráče vyber 1 až 5 podle toho, jak dobrý podle tebe je. Nikdo nevidí, kdo mu co dal.")
        }
      >
        <div className={styles.panelBody}>
          <ProgressMeter
            label={t("Hotovo z celého lobby")}
            done={ratersDone}
            total={totalRaters}
            sub={
              ratersDone >= totalRaters
                ? t("Všichni dohodnotili — můžete losovat týmy.")
                : t("Čeká se na {who}.", {
                    who: withCount(totalRaters - ratersDone, t("hráče"), t("hráče"), t("hráčů")),
                  })
            }
          />

          {rateable.length > 0 ? (
            <ProgressMeter
              label={t("Tvoje hodnocení")}
              done={myRatedCount}
              total={rateable.length}
            />
          ) : null}

          {isAdmin && open ? (
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="secondary" size="lg">
                  <FastForward /> {t("Ukončit hodnocení předčasně")}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("Ukončit hodnocení?")}</DialogTitle>
                  <DialogDescription>
                    {ratersDone >= totalRaters
                      ? t("Všichni jsou hotoví — můžeš rovnou losovat týmy.")
                      : t(
                          "Zatím dohodnotilo {done} z {total} hráčů. Skill score se spočítá z toho, co je odevzdané — kdo nemá žádné hlasy, počítá se jen podle vlastního hodnocení.",
                          { done: ratersDone, total: totalRaters },
                        )}
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="ghost">{t("Zrušit")}</Button>
                  </DialogClose>
                  <Form method="post">
                    <Button type="submit" name="intent" value="end-rating">
                      {t("Ukončit a losovat")}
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
          <AlertDescription>{t("Nejsi na téhle soupisce, takže nehlasuješ.")}</AlertDescription>
        </Alert>
      ) : rateable.length === 0 ? (
        <EmptyState title={t("Není koho hodnotit")}>{t("V lobby zatím nikdo další není.")}</EmptyState>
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
