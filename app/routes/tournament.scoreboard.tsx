import { Trophy } from "lucide-react";

import { ChampionPodium, EmptyState, PlayerChip, RankCell } from "~/components/app-ui";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import {
  ensureTournamentClosed,
  loadFinals,
  loadRoster,
  redirectToActiveStep,
  requireTournament,
  scoringFor,
} from "~/lib/boards.server";
import { playerName } from "~/lib/format";
import { useT } from "~/lib/i18n";
import { requireOnboardedUser } from "~/lib/session.server";
import { cn } from "~/lib/utils";
import styles from "./tournament.scoreboard.module.scss";

import type { Route } from "./+types/tournament.scoreboard";

export function meta() {
  return [{ title: "Žebříček · PUBG LAN" }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireOnboardedUser(request);
  let tournament = await requireTournament(params.tournamentId);
  redirectToActiveStep(tournament);
  const [roster, finals] = await Promise.all([loadRoster(tournament), loadFinals(tournament)]);
  // Landing here right after the last result is saved still shows the podium.
  tournament = await ensureTournamentClosed(tournament, finals);

  return {
    complete: tournament.phase === "complete",
    finalsScoring: scoringFor(tournament, "finals"),
    finals: finals.table.map((row, index) => ({
      ...row,
      rank: index + 1,
      player: playerName(roster.byId.get(row.entityId)),
      avatarUrl: roster.byId.get(row.entityId)?.avatarUrl ?? null,
    })),
  };
}

export default function TournamentScoreboard({ loaderData }: Route.ComponentProps) {
  const { complete, finals, finalsScoring } = loaderData;
  const t = useT();

  const leader = finals.length > 0 ? finals[0] : null;
  const podiumPlaces = complete
    ? finals.slice(0, 3).map((row) => ({
        rank: row.rank as 1 | 2 | 3,
        name: row.player,
        avatarUrl: row.avatarUrl,
        points: row.points,
      }))
    : [];

  return (
    <div className={styles.stack}>
      {podiumPlaces.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("Turnaj dokončen")}</CardTitle>
            <CardDescription>{t("Konečné pořadí po odehrání všech kol.")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ChampionPodium places={podiumPlaces} />
          </CardContent>
        </Card>
      ) : leader ? (
        <Card className={styles.leadCard}>
          <CardHeader>
            <CardTitle className={styles.leadTitle}>
              <Trophy size={20} className={styles.trophyIcon} /> {t("{name} vede", { name: leader.player })}
            </CardTitle>
            <CardDescription>
              <span className="tabular">{leader.points}</span> {t("bodů")} ·{" "}
              <span className="tabular">{leader.kills}</span> {t("zabití")}
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{complete ? t("Konečná tabulka") : t("Žebříček")}</CardTitle>
          <CardDescription>
            {t("Body za umístění ({curve}) plus {kill} za zabití — tým rozdělí body každému členovi stejně.", {
              curve: finalsScoring.placement.join(" · "),
              kill: finalsScoring.killPoints,
            })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {finals.length === 0 ? (
            <EmptyState title={t("Zatím žádné výsledky")}>
              {t("Jak admin zapíše první kolo, objeví se tu žebříček.")}
            </EmptyState>
          ) : (
            <div className={styles.tableScroll}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className={styles.colIndex}>#</TableHead>
                    <TableHead>{t("Hráč")}</TableHead>
                    <TableHead className={styles.right}>{t("Body")}</TableHead>
                    <TableHead className={styles.right}>{t("Zabití")}</TableHead>
                    <TableHead className={styles.right}>{t("Kol")}</TableHead>
                    <TableHead className={styles.right}>{t("Nejlepší")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {finals.map((row) => (
                    <TableRow key={row.entityId}>
                      <TableCell>
                        <RankCell rank={row.rank} />
                      </TableCell>
                      <TableCell>
                        <PlayerChip name={row.player} avatarUrl={row.avatarUrl} size="sm" />
                      </TableCell>
                      <TableCell className={cn("tabular", styles.right, styles.pointsCell)}>
                        {row.points}
                      </TableCell>
                      <TableCell className={cn("tabular", styles.right)}>{row.kills}</TableCell>
                      <TableCell className={cn("tabular", styles.right, styles.mutedRight)}>
                        {row.roundsPlayed}
                      </TableCell>
                      <TableCell className={cn("tabular", styles.right, styles.mutedRight)}>
                        {row.bestPlacement ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
