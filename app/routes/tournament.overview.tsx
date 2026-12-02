import { useEffect } from "react";
import { Lock, LogIn, LogOut, Users } from "lucide-react";
import { Form, Link, data, useRevalidator } from "react-router";

import { ChampionPodium, EmptyState, MapThumb, PlayerAvatar, PlayerChip, PrimaryPanel, RankCell } from "~/components/app-ui";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import {
  buildFinalsRoundViews,
  ensureTournamentClosed,
  loadFinals,
  loadRoster,
  requireTournament,
} from "~/lib/boards.server";
import { playerName, withCount } from "~/lib/format";
import { isLobbyOpen, PHASE_ACTIONS } from "~/lib/phases";
import { requireAdmin, requireOnboardedUser } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";
import { cn } from "~/lib/utils";
import styles from "./tournament.overview.module.scss";

import type { Route } from "./+types/tournament.overview";

/** How often the lobby re-checks who is in. Fast enough to feel live on a LAN. */
const POLL_MS = 3000;

type TournamentSummary = {
  table: Array<{
    rank: number;
    entityId: string;
    name: string;
    avatarUrl: string | null;
    points: number;
    kills: number;
    roundsPlayed: number;
  }>;
  rounds: Array<{
    roundNo: number;
    map: string | null;
    formatLabel: string;
    winner: { label: string; sub: string | null; kills: number } | null;
  }>;
};

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await requireOnboardedUser(request);
  let tournament = await requireTournament(params.tournamentId);
  const roster = await loadRoster(tournament);

  // Closing is checked from here too (not just the Finále tab) so landing on
  // the Lobby after the last round is saved elsewhere still shows the
  // summary instead of a stale "registration closed" message.
  let summary: TournamentSummary | null = null;
  if (tournament.phase === "finals" || tournament.phase === "complete") {
    const finals = await loadFinals(tournament);
    tournament = await ensureTournamentClosed(tournament, finals);
    if (tournament.phase === "complete") {
      const rounds = buildFinalsRoundViews(tournament, finals, roster);
      summary = {
        table: finals.table.map((row, index) => ({
          rank: index + 1,
          entityId: row.entityId,
          name: playerName(roster.byId.get(row.entityId)),
          avatarUrl: roster.byId.get(row.entityId)?.avatarUrl ?? null,
          points: row.points,
          kills: row.kills,
          roundsPlayed: row.roundsPlayed,
        })),
        rounds: rounds.map((r) => {
          const winnerRow = r.rows.find((row) => row.placement === 1) ?? null;
          return {
            roundNo: r.roundNo,
            map: r.map,
            formatLabel: r.formatLabel,
            winner: winnerRow
              ? {
                  label: winnerRow.title ?? winnerRow.names,
                  sub: winnerRow.title ? winnerRow.names : null,
                  kills: winnerRow.kills,
                }
              : null,
          };
        }),
      };
    }
  }

  return {
    tournament,
    isAdmin: user.isAdmin,
    lobbyOpen: isLobbyOpen(tournament.phase),
    isRegistered: roster.players.some((p) => p.id === user.id),
    isFull: roster.players.length >= tournament.maxPlayers,
    players: roster.players.map((p) => ({
      id: p.id,
      name: p.pubgName ?? p.displayName,
      avatarUrl: p.avatarUrl,
      isYou: p.id === user.id,
    })),
    summary,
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
    return { notice: "Registrace uzavřena — spustilo se hodnocení hráčů." };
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

/** Poll while the lobby is open, so the roster fills in without a manual reload. */
function useLivePlayerCount(enabled: boolean) {
  const revalidator = useRevalidator();

  useEffect(() => {
    if (!enabled) return;

    const tick = () => {
      // Skip while the tab is hidden or a reload is already in flight.
      if (document.visibilityState !== "visible") return;
      if (revalidator.state !== "idle") return;
      revalidator.revalidate();
    };

    const id = setInterval(tick, POLL_MS);
    // `visibilitychange` covers switching tabs; `focus` covers switching
    // between two separate browser windows side by side, where the lobby tab
    // never actually becomes hidden — on a LAN night people split screens
    // rather than tabs, so both are needed to catch "just refocused".
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
    // `revalidator` is a stable object whose `.state` is read inside the tick.
  }, [enabled, revalidator]);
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
  return (
    <li className={styles.playerCard}>
      <PlayerAvatar name={player.name} src={player.avatarUrl} size="lg" />
      <div className={styles.playerBody}>
        <p className={styles.playerName}>
          {player.name}
          {player.isYou ? <span className={styles.youTag}>ty</span> : null}
        </p>
      </div>
    </li>
  );
}

/**
 * The tournament's closing screen: podium up top (biggest text on the
 * winner, same medal colours as every other rank cell in the app), the
 * full standings underneath for anyone past 3rd, then a recap of every
 * finals round — map, format, and whoever took it.
 */
function TournamentSummaryView({ summary }: { summary: TournamentSummary }) {
  const podiumPlaces = summary.table.slice(0, 3).map((row) => ({
    rank: row.rank as 1 | 2 | 3,
    name: row.name,
    avatarUrl: row.avatarUrl,
    points: row.points,
  }));

  return (
    <div className={styles.stack}>
      <Card>
        <CardHeader>
          <CardTitle>Turnaj dokončen</CardTitle>
          <CardDescription>Konečné pořadí po odehrání všech kol.</CardDescription>
        </CardHeader>
        <CardContent>
          <ChampionPodium places={podiumPlaces} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Konečná tabulka</CardTitle>
        </CardHeader>
        <CardContent>
          <div className={styles.tableScroll}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className={styles.colIndex}>#</TableHead>
                  <TableHead>Hráč</TableHead>
                  <TableHead className={styles.right}>Body</TableHead>
                  <TableHead className={styles.right}>Zabití</TableHead>
                  <TableHead className={styles.right}>Kol</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.table.map((row) => (
                  <TableRow key={row.entityId}>
                    <TableCell>
                      <RankCell rank={row.rank} />
                    </TableCell>
                    <TableCell>
                      <PlayerChip name={row.name} avatarUrl={row.avatarUrl} size="sm" />
                    </TableCell>
                    <TableCell className={cn("tabular", styles.right)}>{row.points}</TableCell>
                    <TableCell className={cn("tabular", styles.right)}>{row.kills}</TableCell>
                    <TableCell className={cn("tabular", styles.right)}>{row.roundsPlayed}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Odehraná kola</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className={styles.roundRecapList}>
            {summary.rounds.map((round) => (
              <li key={round.roundNo} className={styles.roundRecapRow}>
                {round.map ? <MapThumb map={round.map} /> : null}
                <div className={styles.roundRecapInfo}>
                  <span className={styles.roundRecapTitle}>
                    Kolo {round.roundNo} · {round.formatLabel}
                  </span>
                  <span className={styles.roundRecapMap}>{round.map ?? "—"}</span>
                </div>
                {round.winner ? (
                  <div className={styles.roundRecapWinner}>
                    <span className={styles.roundRecapWinnerLabel}>{round.winner.label}</span>
                    {round.winner.sub ? (
                      <span className={styles.roundRecapWinnerSub}>{round.winner.sub}</span>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

export default function TournamentLobby({ loaderData, actionData }: Route.ComponentProps) {
  const { tournament, isAdmin, lobbyOpen, isRegistered, isFull, players, summary } = loaderData;
  const error = actionData && "error" in actionData ? actionData.error : null;
  const notice = actionData && "notice" in actionData ? actionData.notice : null;

  useLivePlayerCount(lobbyOpen);

  if (tournament.phase === "complete" && summary) {
    return <TournamentSummaryView summary={summary} />;
  }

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

      {/* The one action for a player on this screen: be in the lobby, or not. */}
      {lobbyOpen ? (
        <PrimaryPanel
          tone="accent"
          title={isRegistered ? "Jsi v lobby" : "Přidej se do lobby"}
          description={
            isRegistered
              ? "Počkej, než se sejdou ostatní. Až admin uzavře registraci, začne hodnocení hráčů."
              : "Přidej se a počkej na ostatní. Registraci uzavírá admin."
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
                <LogOut /> Odejít z lobby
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
                <LogIn /> {isFull ? "Lobby je plné" : "Přidat se do lobby"}
              </Button>
            )}
          </Form>
        </PrimaryPanel>
      ) : (
        <PrimaryPanel
          title={PHASE_ACTIONS[tournament.phase]}
          description="Registrace je uzavřená. Turnaj pokračuje dalším krokem."
        >
          <Button asChild size="lg" className={styles.phaseButton}>
            <Link to={tournament.phase === "ranking" ? "rank" : "teams"}>
              {tournament.phase === "ranking" ? "Hodnotit hráče" : "Zobrazit týmy"}
            </Link>
          </Button>
        </PrimaryPanel>
      )}

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>
            <Users size={20} className={styles.sectionIcon} />
            Hráči v lobby
            <span className={cn("tabular", styles.countPill)}>
              {players.length}/{tournament.maxPlayers}
            </span>
          </h2>

          {isAdmin && lobbyOpen ? (
            <Dialog>
              <DialogTrigger asChild>
                <Button size="lg" variant="secondary" disabled={players.length < 2}>
                  <Lock /> Uzavřít registraci
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Uzavřít registraci?</DialogTitle>
                  <DialogDescription>
                    Nikdo další se už nebude moct přidat a{" "}
                    {withCount(players.length, "hráč", "hráči", "hráčů")} v lobby
                    začne hodnotit ostatní. Zpět to jde jen přes administraci.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="ghost">Zrušit</Button>
                  </DialogClose>
                  <Form method="post">
                    <Button type="submit" name="intent" value="close-registration">
                      Uzavřít registraci
                    </Button>
                  </Form>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : null}
        </div>

        {players.length === 0 ? (
          <EmptyState title="Zatím tu nikdo není">
            Pošli ostatním odkaz na tuhle stránku — zaregistrují se jménem a
            přidají se sami.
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
