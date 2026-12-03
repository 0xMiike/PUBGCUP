import { Lock, LogIn, LogOut, Users } from "lucide-react";
import { Form, data, redirect } from "react-router";

import { EmptyState, PlayerAvatar, PrimaryPanel } from "~/components/app-ui";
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
import { loadRoster, requireTournament } from "~/lib/boards.server";
import { withCount } from "~/lib/format";
import { useT } from "~/lib/i18n";
import { isLobbyOpen } from "~/lib/phases";
import { requireAdmin, requireOnboardedUser } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";
import { useLiveRevalidate } from "~/lib/use-live-revalidate";
import { cn } from "~/lib/utils";
import { useActionToast } from "~/lib/use-action-toast";
import styles from "./tournament.overview.module.scss";

import type { Route } from "./+types/tournament.overview";

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId);

  // The Lobby tab only exists while registration is open. Once it closes,
  // the tournament URL lands on whatever matters for the current phase.
  if (!isLobbyOpen(tournament.phase)) {
    const base = `/t/${tournament.id}`;
    if (tournament.phase === "ranking") throw redirect(`${base}/rank`);
    if (tournament.phase === "complete") throw redirect(`${base}/scoreboard`);
    throw redirect(`${base}/finals`);
  }

  const roster = await loadRoster(tournament);

  return {
    tournament,
    isAdmin: user.isAdmin,
    isRegistered: roster.players.some((p) => p.id === user.id),
    isFull: roster.players.length >= tournament.maxPlayers,
    players: roster.players.map((p) => ({
      id: p.id,
      name: p.displayName,
      avatarUrl: p.avatarUrl,
      isYou: p.id === user.id,
    })),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const user = await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId);
  const form = await request.formData();
  const intent = form.get("intent");
  const store = getStore();

  if (intent === "close-registration") {
    // Re-check as admin: the buttons are hidden for players, but the action is
    // the real boundary.
    await requireAdmin(request);
    if (!isLobbyOpen(tournament.phase)) {
      return data({ error: "Registrace už je uzavřená." }, { status: 400 });
    }
    const roster = await loadRoster(tournament);
    if (roster.players.length < 2) {
      return data(
        { error: "V lobby musí být aspoň dva hráči, než se dá registrace uzavřít." },
        { status: 400 },
      );
    }
    await store.updateTournament(tournament.id, { phase: "ranking" });
    // The Lobby tab goes away with registration — move straight on to rating.
    throw redirect(`/t/${tournament.id}/rank`);
  }

  if (intent === "join") {
    if (!isLobbyOpen(tournament.phase)) {
      return data({ error: "Registrace je uzavřená." }, { status: 400 });
    }
    const registrations = await store.listRegistrations(tournament.id);
    if (registrations.some((r) => r.userId === user.id)) return { notice: null };
    if (registrations.length >= tournament.maxPlayers) {
      return data({ error: "Lobby je plné." }, { status: 400 });
    }
    await store.register(tournament.id, user.id);
    return { notice: "Jsi v lobby." };
  }

  if (intent === "leave") {
    if (!isLobbyOpen(tournament.phase)) {
      return data(
        { error: "Registrace je uzavřená — o odebrání požádej admina." },
        { status: 400 },
      );
    }
    await store.unregister(tournament.id, user.id);
    return { notice: "Odešel jsi z lobby." };
  }

  return data({ error: "Neznámá akce." }, { status: 400 });
}

function PlayerCard({
  player,
}: {
  player: {
    name: string;
    avatarUrl: string | null;
    isYou: boolean;
  };
}) {
  const t = useT();
  return (
    <li className={styles.playerCard}>
      <PlayerAvatar name={player.name} src={player.avatarUrl} size="lg" />
      <div className={styles.playerBody}>
        <p className={styles.playerName}>
          {player.name}
          {player.isYou ? <span className={styles.youTag}>{t("ty")}</span> : null}
        </p>
      </div>
    </li>
  );
}

export default function TournamentLobby({ loaderData, actionData }: Route.ComponentProps) {
  const { tournament, isAdmin, isRegistered, isFull, players } = loaderData;
  useActionToast(actionData);
  const t = useT();

  // Poll while the lobby is open, so the roster fills in without a manual reload.
  useLiveRevalidate(true);

  return (
    <div className={styles.stack}>

      {/* The one action for a player on this screen: be in the lobby, or not. */}
      <PrimaryPanel
        tone="accent"
        title={isRegistered ? t("Jsi v lobby") : t("Přidej se do lobby")}
        description={
          isRegistered
            ? t("Počkej, než se sejdou ostatní. Až admin uzavře registraci, začne hodnocení hráčů.")
            : t("Přidej se a počkej na ostatní. Registraci uzavírá admin.")
        }
      >
        <Form method="post">
          {isRegistered ? (
            <Button
              type="submit"
              name="intent"
              value="leave"
              size="lg"
              variant="outline"
              className={styles.ctaButton}
            >
              <LogOut /> {t("Odejít z lobby")}
            </Button>
          ) : (
            <Button
              type="submit"
              name="intent"
              value="join"
              size="lg"
              disabled={isFull}
              className={styles.ctaButton}
            >
              <LogIn /> {isFull ? t("Lobby je plné") : t("Přidat se do lobby")}
            </Button>
          )}
        </Form>
      </PrimaryPanel>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>
            <Users size={20} className={styles.sectionIcon} />
            {t("Hráči v lobby")}
            <span className={cn("tabular", styles.countPill)}>
              {players.length}/{tournament.maxPlayers}
            </span>
          </h2>

          {isAdmin ? (
            <Dialog>
              <DialogTrigger asChild>
                <Button size="lg" variant="secondary" disabled={players.length < 2}>
                  <Lock /> {t("Uzavřít registraci")}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("Uzavřít registraci?")}</DialogTitle>
                  <DialogDescription>
                    {t(
                      "Nikdo další se už nebude moct přidat a {who} v lobby začne hodnotit ostatní. Zpět to jde jen přes administraci.",
                      { who: withCount(players.length, t("hráč"), t("hráči"), t("hráčů")) },
                    )}
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="ghost">{t("Zrušit")}</Button>
                  </DialogClose>
                  <Form method="post">
                    <Button type="submit" name="intent" value="close-registration">
                      {t("Uzavřít registraci")}
                    </Button>
                  </Form>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : null}
        </div>

        {players.length === 0 ? (
          <EmptyState title={t("Zatím tu nikdo není")}>
            {t("Pošli ostatním odkaz na tuhle stránku — zaregistrují se jménem a přidají se sami.")}
          </EmptyState>
        ) : (
          <ul className={styles.playerGrid}>
            {players.map((player) => (
              <PlayerCard key={player.id} player={player} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
