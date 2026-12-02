import { Plus, Save, Trash2 } from "lucide-react";
import { Form, data } from "react-router";

import { EmptyState, PlayerChip, RankCell } from "~/components/app-ui";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { loadRoster, loadSolo, requireTournament, scoringFor } from "~/lib/boards.server";
import { withCount } from "~/lib/format";
import { requireAdmin, requireOnboardedUser } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";
import { PUBG_MAPS, UNDECIDED_MAP } from "~/lib/tournament";
import { cn } from "~/lib/utils";
import styles from "./tournament.solo.module.scss";

import { playerName } from "~/lib/format";

import type { Route } from "./+types/tournament.solo";

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId);
  const [roster, solo] = await Promise.all([loadRoster(tournament), loadSolo(tournament)]);

  return {
    isAdmin: user.isAdmin,
    scoring: scoringFor(tournament, "solo"),
    players: roster.players.map((p) => ({
      id: p.id,
      displayName: playerName(p),
      avatarUrl: p.avatarUrl,
    })),
    rounds: solo.rounds.map((round) => ({
      id: round.id,
      roundNo: round.roundNo,
      map: round.map,
      // Flattened to a plain record so the payload is boring to serialize.
      results: Object.fromEntries(
        [...(solo.byRound.get(round.id) ?? new Map())].map(([userId, result]) => [
          userId,
          { placement: result.placement, kills: result.kills },
        ]),
      ),
    })),
    table: solo.table.map((row, index) => ({
      ...row,
      rank: index + 1,
      player: playerName(roster.byId.get(row.entityId)),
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

  if (intent === "add-round") {
    const rawMap = String(form.get("map") ?? "").trim();
    const map = rawMap && rawMap !== UNDECIDED_MAP ? rawMap : null;
    const round = await store.createRound(tournament.id, "solo", map);
    return { notice: `Kolo ${round.roundNo} přidáno.` };
  }

  if (intent === "delete-round") {
    await store.deleteRound(String(form.get("roundId") ?? ""));
    return { notice: "Kolo smazáno." };
  }

  if (intent === "save-results") {
    const roundId = String(form.get("roundId") ?? "");
    const roster = await loadRoster(tournament);

    const entries: Array<{ userId: string; placement: number; kills: number }> = [];
    for (const player of roster.players) {
      const rawPlacement = form.get(`placement_${player.id}`);
      // A blank placement means "did not play this round", which is not an error.
      if (typeof rawPlacement !== "string" || rawPlacement.trim() === "") continue;

      const placement = Number(rawPlacement);
      const kills = Number(form.get(`kills_${player.id}`) ?? 0);
      if (!Number.isInteger(placement) || placement < 1) {
        return data(
          { error: `${player.displayName}: umístění musí být celé číslo od 1 výš.` },
          { status: 400 },
        );
      }
      if (!Number.isInteger(kills) || kills < 0) {
        return data(
          { error: `${player.displayName}: počet zabití musí být 0 nebo víc.` },
          { status: 400 },
        );
      }
      entries.push({ userId: player.id, placement, kills });
    }

    // Two players cannot share a finishing position in a solo match; catching it
    // here beats silently scoring a typo.
    const placements = entries.map((e) => e.placement);
    const duplicate = placements.find((p, i) => placements.indexOf(p) !== i);
    if (duplicate !== undefined) {
      return data(
        { error: `Umístění ${duplicate} je zadané dvakrát. Každá pozice je jedinečná.` },
        { status: 400 },
      );
    }

    await Promise.all(
      entries.map((entry) => store.upsertSoloResult({ roundId, ...entry })),
    );
    return {
      notice: `Uloženo ${withCount(entries.length, "výsledek", "výsledky", "výsledků")}.`,
    };
  }

  return data({ error: "Neznámá akce." }, { status: 400 });
}

export default function TournamentSolo({ loaderData, actionData }: Route.ComponentProps) {
  const { isAdmin, players, rounds, table, scoring } = loaderData;
  const error = actionData && "error" in actionData ? actionData.error : null;
  const notice = actionData && "notice" in actionData ? actionData.notice : null;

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

      <Card>
        <CardHeader>
          <CardTitle>Sólo tabulka</CardTitle>
          <CardDescription>
            Body za umístění {scoring.placement.join(" · ")} pro pozice 1–
            {scoring.placement.length}, plus {scoring.killPoints} za každé zabití. Při
            shodě rozhoduje celkový počet zabití, pak nejlepší umístění.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {table.length === 0 ? (
            <EmptyState title="Zatím žádné výsledky">
              {isAdmin
                ? "Níže přidej kolo a zapiš, kdo kde skončil."
                : "Výsledky po každém kole zapisuje admin."}
            </EmptyState>
          ) : (
            <div className={styles.tableScroll}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className={styles.colIndex}>#</TableHead>
                    <TableHead>Hráč</TableHead>
                    <TableHead className={styles.right}>Body</TableHead>
                    <TableHead className={styles.right}>Za umístění</TableHead>
                    <TableHead className={styles.right}>Zabití</TableHead>
                    <TableHead className={styles.right}>Kol</TableHead>
                    <TableHead className={styles.right}>Nejlepší</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {table.map((row) => (
                    <TableRow key={row.entityId}>
                      <TableCell>
                        <RankCell rank={row.rank} />
                      </TableCell>
                      <TableCell>
                        <PlayerChip name={row.player} avatarUrl={row.avatarUrl} />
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

      {isAdmin ? (
        <Card>
          <CardHeader>
            <CardTitle>Přidat sólo kolo</CardTitle>
            <CardDescription>
              Odehrajte jich tolik, kolik večer dovolí — při čtyřech až šesti se
              tabulka stihne ustálit.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form method="post" className={styles.addForm}>
              <input type="hidden" name="intent" value="add-round" />
              <div>
                <Label htmlFor="map">Mapa</Label>
                <Select name="map" defaultValue={PUBG_MAPS[0]}>
                  <SelectTrigger id="map" className={styles.mapSelect}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={UNDECIDED_MAP}>? Určíme hlasováním</SelectItem>
                    {PUBG_MAPS.map((map) => (
                      <SelectItem key={map} value={map}>
                        {map}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit">
                <Plus /> Přidat kolo {rounds.length + 1}
              </Button>
            </Form>
          </CardContent>
        </Card>
      ) : null}

      {rounds.map((round) => (
        <Card key={round.id}>
          <CardHeader>
            <CardTitle className={styles.roundTitle}>
              <span>
                Kolo {round.roundNo}
                {round.map ? <span className={styles.roundMap}>{round.map}</span> : null}
              </span>
              {isAdmin ? (
                <Form method="post">
                  <input type="hidden" name="intent" value="delete-round" />
                  <input type="hidden" name="roundId" value={round.id} />
                  <Button type="submit" variant="destructive" size="sm">
                    <Trash2 /> Smazat kolo
                  </Button>
                </Form>
              ) : null}
            </CardTitle>
            <CardDescription>
              {isAdmin
                ? "Komu toto kolo vynechal, nech umístění prázdné."
                : `Zapsáno ${Object.keys(round.results).length} z ${players.length} výsledků.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isAdmin ? (
              <Form method="post" className={styles.resultsForm}>
                <input type="hidden" name="intent" value="save-results" />
                <input type="hidden" name="roundId" value={round.id} />
                <div className={styles.playerGrid}>
                  {players.map((player) => {
                    const existing = round.results[player.id];
                    return (
                      <div key={player.id} className={styles.playerRow}>
                        <span className={styles.playerName}>
                          <PlayerChip name={player.displayName} avatarUrl={player.avatarUrl} />
                        </span>
                        <span className={styles.fieldGroup}>
                          <Label
                            htmlFor={`placement_${round.id}_${player.id}`}
                            className={styles.fieldLabel}
                          >
                            Poz.
                          </Label>
                          <Input
                            id={`placement_${round.id}_${player.id}`}
                            name={`placement_${player.id}`}
                            type="number"
                            min={1}
                            inputMode="numeric"
                            defaultValue={existing?.placement ?? ""}
                            className={cn("tabular", styles.numberInput)}
                          />
                        </span>
                        <span className={styles.fieldGroup}>
                          <Label
                            htmlFor={`kills_${round.id}_${player.id}`}
                            className={styles.fieldLabel}
                          >
                            Zabití
                          </Label>
                          <Input
                            id={`kills_${round.id}_${player.id}`}
                            name={`kills_${player.id}`}
                            type="number"
                            min={0}
                            inputMode="numeric"
                            defaultValue={existing?.kills ?? 0}
                            className={cn("tabular", styles.numberInput)}
                          />
                        </span>
                      </div>
                    );
                  })}
                </div>
                <Button type="submit">
                  <Save /> Uložit kolo {round.roundNo}
                </Button>
              </Form>
            ) : (
              <ul className={styles.readOnlyList}>
                {players.map((player) => {
                  const existing = round.results[player.id];
                  return (
                    <li key={player.id} className={styles.readOnlyRow}>
                      <PlayerChip name={player.displayName} avatarUrl={player.avatarUrl} />
                      <span className={cn("tabular", styles.readOnlyMeta)}>
                        {existing
                          ? `#${existing.placement} · ${existing.kills} zabití`
                          : "nehrál"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
