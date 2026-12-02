import { Trophy } from "lucide-react";

import { EmptyState, PlayerChip, RankCell } from "~/components/app-ui";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { loadFinals, loadRoster, requireTournament, scoringFor } from "~/lib/boards.server";
import { playerName } from "~/lib/format";
import { requireOnboardedUser } from "~/lib/session.server";
import { cn } from "~/lib/utils";
import styles from "./tournament.scoreboard.module.scss";

import type { Route } from "./+types/tournament.scoreboard";

export function meta() {
  return [{ title: "Žebříček · PUBG LAN" }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId);
  const [roster, finals] = await Promise.all([loadRoster(tournament), loadFinals(tournament)]);

  return {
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
  const { finals, finalsScoring } = loaderData;

  const leader = finals.length > 0 ? finals[0] : null;

  return (
    <div className={styles.stack}>
      {leader ? (
        <Card className={styles.leadCard}>
          <CardHeader>
            <CardTitle className={styles.leadTitle}>
              <Trophy size={20} className={styles.trophyIcon} /> {leader.player} vede
            </CardTitle>
            <CardDescription>
              <span className="tabular">{leader.points}</span> bodů ·{" "}
              <span className="tabular">{leader.kills}</span> zabití
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Žebříček</CardTitle>
          <CardDescription>
            Body za umístění ({finalsScoring.placement.join(" · ")}) plus{" "}
            {finalsScoring.killPoints} za zabití — tým rozdělí body každému členovi stejně.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {finals.length === 0 ? (
            <EmptyState title="Zatím žádné výsledky">
              Jak admin zapíše první kolo, objeví se tu žebříček.
            </EmptyState>
          ) : (
            <div className={styles.tableScroll}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className={styles.colIndex}>#</TableHead>
                    <TableHead>Hráč</TableHead>
                    <TableHead className={styles.right}>Body</TableHead>
                    <TableHead className={styles.right}>Zabití</TableHead>
                    <TableHead className={styles.right}>Kol</TableHead>
                    <TableHead className={styles.right}>Nejlepší</TableHead>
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
