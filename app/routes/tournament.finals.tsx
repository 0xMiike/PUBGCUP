import { Save } from "lucide-react";
import { Form, Link, data } from "react-router";

import { ChampionPodium, EmptyState, PlayerChip, RankCell } from "~/components/app-ui";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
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
  ensureFinalsSchedule,
  ensureFreshTeamDraft,
  ensureTournamentClosed,
  loadFinals,
  loadRoster,
  redirectToActiveStep,
  requireTournament,
  scoringFor,
} from "~/lib/boards.server";
import { playerName, withCount } from "~/lib/format";
import { useT } from "~/lib/i18n";
import { requireAdmin, requireOnboardedUser } from "~/lib/session.server";
import { teamSizeLabel } from "~/lib/skill";
import { getStore } from "~/lib/store/index.server";
import { cn } from "~/lib/utils";
import { useActionToast } from "~/lib/use-action-toast";
import styles from "./tournament.finals.module.scss";

import type { Route } from "./+types/tournament.finals";

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await requireOnboardedUser(request);
  let tournament = await requireTournament(params.tournamentId);
  redirectToActiveStep(tournament);
  const roster = await loadRoster(tournament);
  // The finals are a fixed 5-round schedule — nobody has to assemble it,
  // it just exists the moment anyone looks at this page. Below 11 players the
  // nominal trio rounds play as duo instead (see `suggestedTeamSize`).
  await ensureFinalsSchedule(tournament, roster.players.length);
  // Likewise, the next round's teams are drafted the moment they're needed —
  // nobody has to visit the Teams tab first just to see who's playing.
  await ensureFreshTeamDraft(tournament, await loadFinals(tournament), roster);
  const finals = await loadFinals(tournament);
  // The moment the solo decider's result lands, the tournament is over —
  // nobody has to remember to close it by hand.
  tournament = await ensureTournamentClosed(tournament, finals);

  return {
    isAdmin: user.isAdmin,
    phase: tournament.phase,
    scoring: scoringFor(tournament, "finals"),
    rounds: buildFinalsRoundViews(tournament, finals, roster),
    table: finals.table.map((row, index) => ({
      ...row,
      rank: index + 1,
      name: playerName(roster.byId.get(row.entityId)),
      avatarUrl: roster.byId.get(row.entityId)?.avatarUrl ?? null,
    })),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);
  const tournament = await requireTournament(params.tournamentId);
  const form = await request.formData();
  const intent = form.get("intent");
  const store = getStore();

  if (intent === "save-results") {
    const roundId = String(form.get("roundId") ?? "");

    const keys = new Set<string>();
    for (const name of form.keys()) {
      const match = /^placement_(.+)$/.exec(name);
      if (match) keys.add(match[1]);
    }

    const entries: Array<{ teamId: string; memberIds: string[]; placement: number; kills: number }> = [];
    for (const key of keys) {
      const rawPlacement = form.get(`placement_${key}`);
      // A blank placement means "this row wasn't in the match", not an error.
      if (typeof rawPlacement !== "string" || rawPlacement.trim() === "") continue;

      const placement = Number(rawPlacement);
      const kills = Number(form.get(`kills_${key}`) ?? 0);
      let memberIds: unknown;
      try {
        memberIds = JSON.parse(String(form.get(`members_${key}`) ?? "[]"));
      } catch {
        memberIds = [];
      }
      if (
        !Array.isArray(memberIds) ||
        memberIds.length === 0 ||
        !memberIds.every((id) => typeof id === "string")
      ) {
        return data({ error: "Neplatný řádek výsledků." }, { status: 400 });
      }
      if (!Number.isInteger(placement) || placement < 1) {
        return data(
          { error: "Umístění musí být celé číslo od 1 výš." },
          { status: 400 },
        );
      }
      if (!Number.isInteger(kills) || kills < 0) {
        return data({ error: "Počet zabití musí být 0 nebo víc." }, { status: 400 });
      }
      entries.push({ teamId: key, memberIds, placement, kills });
    }

    const placements = entries.map((e) => e.placement);
    const duplicate = placements.find((p, i) => placements.indexOf(p) !== i);
    if (duplicate !== undefined) {
      return data(
        { error: `Umístění ${duplicate} je zadané dvakrát. Každá pozice je jedinečná.` },
        { status: 400 },
      );
    }

    await Promise.all(entries.map((entry) => store.upsertFinalsResult({ roundId, ...entry })));
    return {
      notice: `Uloženo ${withCount(entries.length, "výsledek", "výsledky", "výsledků")}.`,
    };
  }

  return data({ error: "Neznámá akce." }, { status: 400 });
}

export default function TournamentFinals({ loaderData, actionData }: Route.ComponentProps) {
  const { isAdmin, phase, scoring, rounds, table } = loaderData;
  useActionToast(actionData);
  const t = useT();

  const podiumPlaces =
    phase === "complete"
      ? table.slice(0, 3).map((row, index) => ({ ...row, rank: (index + 1) as 1 | 2 | 3 }))
      : [];

  return (
    <div className={styles.stack}>

      {podiumPlaces.length > 0 ? (
        <Card className={styles.championCard}>
          <CardHeader>
            <CardTitle>{t("Turnaj skončil")}</CardTitle>
            <CardDescription>
              {t("Konečné pořadí přes všech {what}.", { what: withCount(5, t("kolo"), t("kola"), t("kol")) })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChampionPodium places={podiumPlaces} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("Tabulka")}</CardTitle>
          <CardDescription>
            {t(
              "Body za umístění {curve} plus {kill} za každé zabití, sečteno za každého hráče přes všech 5 kol — tým rozdělení body dostane každý jeho člen stejně.",
              { curve: scoring.placement.join(" · "), kill: scoring.killPoints },
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {table.length === 0 ? (
            <EmptyState title={t("Zatím žádné finálové výsledky")}>
              {isAdmin
                ? t("Zapiš výsledky u kol níže, jak se odehrají.")
                : t("Výsledky se objeví, jak je admin zapíše.")}
            </EmptyState>
          ) : (
            <div className={styles.tableScroll}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className={styles.colIndex}>#</TableHead>
                    <TableHead>{t("Hráč")}</TableHead>
                    <TableHead className={styles.right}>{t("Body")}</TableHead>
                    <TableHead className={styles.right}>{t("Za umístění")}</TableHead>
                    <TableHead className={styles.right}>{t("Zabití")}</TableHead>
                    <TableHead className={styles.right}>{t("Kol")}</TableHead>
                    <TableHead className={styles.right}>{t("Nejlepší")}</TableHead>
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
                      <TableCell className={cn("tabular", styles.right, styles.mutedRight)}>
                        {row.placementPoints}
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

      {rounds.map((round) => (
        <Card key={round.id}>
          <CardHeader>
            <CardTitle className={styles.roundTitle}>
              <span>
                {t("Kolo {n}", { n: round.roundNo })}
                <span className={styles.roundMap}>{round.formatLabel}</span>
                {round.map ? <span className={styles.roundMap}>{round.map}</span> : null}
              </span>
            </CardTitle>
            <CardDescription>
              {round.pending ? (
                <>
                  {t("Mapa a pohled se ještě hlasují —")}{" "}
                  <Link to={`../rounds/${round.id}/vote`} className={styles.link}>
                    {t("jít hlasovat")}
                  </Link>
                  .
                </>
              ) : (
                t("Zapsáno {done} z {total}.", {
                  done: round.rows.filter((r) => r.placement !== null).length,
                  total: round.rows.length,
                })
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {round.needsDraft ? (
              <EmptyState
                title={t("Potřebuješ týmy po {n} ({size})", {
                  n: round.requiredTeamSize ?? "",
                  size: teamSizeLabel(round.requiredTeamSize!).toLowerCase(),
                })}
              >
                {t("Aktuálně vylosované týmy nesedí na formát tohoto kola. Jdi do")}{" "}
                <Link to="../teams" className={styles.link}>
                  {t("Týmů")}
                </Link>{" "}
                {t("a vylosuj znovu v odpovídající velikosti.")}
              </EmptyState>
            ) : round.rows.length === 0 ? (
              <EmptyState title={t("Nikdo na soupisce")} />
            ) : isAdmin ? (
              <Form method="post" className={styles.resultsForm}>
                <input type="hidden" name="intent" value="save-results" />
                <input type="hidden" name="roundId" value={round.id} />
                <div className={styles.teamGrid}>
                  {round.rows.map((row) => (
                    <div key={row.key} className={styles.teamRow}>
                      <input
                        type="hidden"
                        name={`members_${row.key}`}
                        value={JSON.stringify(row.memberIds)}
                      />
                      <span className={styles.teamInfo}>
                        {row.title ? (
                          <>
                            <span className={cn(styles.truncate, styles.teamName)}>
                              {t(row.title)}
                            </span>
                            <span className={styles.teamMembers}>
                              {row.names}
                            </span>
                          </>
                        ) : (
                          <PlayerChip name={row.names} avatarUrl={row.avatarUrl} size="sm" />
                        )}
                      </span>
                      <span className={styles.fieldGroup}>
                        <Label htmlFor={`placement_${round.id}_${row.key}`} className={styles.fieldLabel}>
                          {t("Poz.")}
                        </Label>
                        <Input
                          id={`placement_${round.id}_${row.key}`}
                          name={`placement_${row.key}`}
                          type="number"
                          min={1}
                          inputMode="numeric"
                          defaultValue={row.placement ?? ""}
                          className={cn("tabular", styles.numberInput)}
                        />
                      </span>
                      <span className={styles.fieldGroup}>
                        <Label htmlFor={`kills_${round.id}_${row.key}`} className={styles.fieldLabel}>
                          {t("Zabití")}
                        </Label>
                        <Input
                          id={`kills_${round.id}_${row.key}`}
                          name={`kills_${row.key}`}
                          type="number"
                          min={0}
                          inputMode="numeric"
                          defaultValue={row.kills}
                          className={cn("tabular", styles.numberInput)}
                        />
                      </span>
                    </div>
                  ))}
                </div>
                <Button type="submit">
                  <Save /> {t("Uložit kolo {n}", { n: round.roundNo })}
                </Button>
              </Form>
            ) : (
              <ul className={styles.readOnlyList}>
                {round.rows.map((row) => (
                  <li key={row.key} className={styles.readOnlyRow}>
                    <span className={styles.readOnlyInfo}>
                      {row.title ? (
                        <>
                          <span className={cn(styles.truncate, styles.teamName)}>{t(row.title)}</span>
                          <span className={styles.teamMembers}>{row.names}</span>
                        </>
                      ) : (
                        <PlayerChip name={row.names} avatarUrl={row.avatarUrl} size="sm" />
                      )}
                    </span>
                    <span className={cn("tabular", styles.readOnlyMeta)}>
                      {row.placement !== null ? `#${row.placement} · ${t("{n} zabití", { n: row.kills })}` : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
