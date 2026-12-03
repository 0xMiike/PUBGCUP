import { Link, data } from "react-router";

import { EmptyState, MapThumb, PlayerChip, RankCell } from "~/components/app-ui";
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
  buildFinalsRoundViews,
  ensureFreshTeamDraft,
  loadFinals,
  loadRoster,
  redirectToActiveStep,
  requireTournament,
  scoringFor,
} from "~/lib/boards.server";
import { playerName } from "~/lib/format";
import { useT } from "~/lib/i18n";
import { requireOnboardedUser } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";
import { cn } from "~/lib/utils";
import styles from "./tournament.round-results.module.scss";

import type { Route } from "./+types/tournament.round-results";

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    {
      title: loaderData ? `Kolo ${loaderData.round.roundNo} · PUBG LAN` : "Výsledky kola · PUBG LAN",
    },
  ];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId);
  redirectToActiveStep(tournament);

  const round = await getStore().getRound(params.roundId);
  if (!round || round.tournamentId !== tournament.id || round.stage !== "finals") {
    throw data("Kolo nenalezeno", { status: 404 });
  }

  const roster = await loadRoster(tournament);
  // Drafted the moment it's needed — clicking into an upcoming round shows
  // its teams even if nobody has visited the Teams tab yet.
  await ensureFreshTeamDraft(tournament, await loadFinals(tournament), roster);
  const finals = await loadFinals(tournament);
  const view = buildFinalsRoundViews(tournament, finals, roster).find((v) => v.id === round.id)!;

  return {
    tournamentId: tournament.id,
    round: view,
    scoring: scoringFor(tournament, "finals"),
    table: finals.table.map((row, index) => ({
      ...row,
      rank: index + 1,
      name: playerName(roster.byId.get(row.entityId)),
      avatarUrl: roster.byId.get(row.entityId)?.avatarUrl ?? null,
    })),
  };
}

export default function TournamentRoundResults({ loaderData }: Route.ComponentProps) {
  const { tournamentId, round, scoring, table } = loaderData;
  const t = useT();

  const playedRows = [...round.rows]
    .filter((r) => r.placement !== null)
    .sort((a, b) => a.placement! - b.placement!);
  const isPlayed = playedRows.length > 0;
  const hasLineup = !isPlayed && round.rows.length > 0;

  return (
    <div className={styles.page}>
      <Link to={`/t/${tournamentId}/finals`} className={styles.backLink}>
        {t("← Zpět na finále")}
      </Link>

      <Card>
        <CardHeader>
          <CardTitle className={styles.title}>
            {t("Kolo {n}", { n: round.roundNo })} · {round.formatLabel}
          </CardTitle>
          <CardDescription>{round.map ?? t("Mapa se ještě hlasuje.")}</CardDescription>
        </CardHeader>
        <CardContent className={styles.roundContent}>
          {round.map ? <MapThumb map={round.map} size="xl" className={styles.mapHero} /> : null}

          {isPlayed ? (
            <ol className={styles.resultsList}>
              {playedRows.map((row) => (
                <li key={row.key} className={styles.resultRow}>
                  <RankCell rank={row.placement!} />
                  <span className={styles.resultInfo}>
                    {row.title ? (
                      <>
                        <span className={cn(styles.truncate, styles.resultTitle)}>{t(row.title)}</span>
                        <span className={cn(styles.truncate, styles.resultNames)}>{row.names}</span>
                      </>
                    ) : (
                      <PlayerChip name={row.names} avatarUrl={row.avatarUrl} size="sm" />
                    )}
                  </span>
                  <span className={cn("tabular", styles.resultKills)}>{t("{n} zabití", { n: row.kills })}</span>
                </li>
              ))}
            </ol>
          ) : hasLineup ? (
            <>
              <p className={styles.lineupHint}>
                {t("Sestava pro tohle kolo — ještě bez výsledků.")}
              </p>
              <ol className={styles.resultsList}>
                {round.rows.map((row) => (
                  <li key={row.key} className={styles.resultRow}>
                    <span className={styles.resultInfo}>
                      {row.title ? (
                        <>
                          <span className={cn(styles.truncate, styles.resultTitle)}>{t(row.title)}</span>
                          <span className={cn(styles.truncate, styles.resultNames)}>{row.names}</span>
                        </>
                      ) : (
                        <PlayerChip name={row.names} avatarUrl={row.avatarUrl} size="sm" />
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <EmptyState title={t("Zatím žádné výsledky")}>
              {round.pending
                ? t("Mapa a pohled se ještě hlasují.")
                : t("Výsledky se objeví, jak je admin zapíše.")}
            </EmptyState>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("Celkový žebříček")}</CardTitle>
          <CardDescription>
            {t("Body za umístění ({curve}) plus {kill} za zabití — přes celý turnaj.", {
              curve: scoring.placement.join(" · "),
              kill: scoring.killPoints,
            })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {table.length === 0 ? (
            <EmptyState title={t("Zatím žádné výsledky")} />
          ) : (
            <div className={styles.tableScroll}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className={styles.colIndex}>#</TableHead>
                    <TableHead>{t("Hráč")}</TableHead>
                    <TableHead className={styles.right}>{t("Body")}</TableHead>
                    <TableHead className={styles.right}>{t("Zabití")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {table.map((row) => (
                    <TableRow key={row.entityId}>
                      <TableCell>
                        <RankCell rank={row.rank} />
                      </TableCell>
                      <TableCell>
                        <PlayerChip name={row.name} avatarUrl={row.avatarUrl} size="sm" />
                      </TableCell>
                      <TableCell className={cn("tabular", styles.right, styles.pointsCell)}>
                        {row.points}
                      </TableCell>
                      <TableCell className={cn("tabular", styles.right)}>{row.kills}</TableCell>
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
