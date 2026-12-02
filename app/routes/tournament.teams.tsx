import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Lock,
  Shuffle,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Form, data, useNavigation } from "react-router";

import {
  EmptyState,
  PlayerAvatar,
  PlayerChip,
  PrimaryPanel,
  ScoreBadge,
  Stat,
  StatRow,
} from "~/components/app-ui";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import {
  ensureFreshTeamDraft,
  loadDraftPool,
  loadFinals,
  loadRoster,
  loadSkill,
  playedTeamRoundNos,
  redraftTeams,
  requireTournament,
} from "~/lib/boards.server";
import { formatDecimal, withCount } from "~/lib/format";
import { requireAdmin, requireOnboardedUser } from "~/lib/session.server";
import { teamSizeLabel } from "~/lib/skill";
import { getStore } from "~/lib/store/index.server";
import { nextTeamRound } from "~/lib/tournament";
import { cn } from "~/lib/utils";
import styles from "./tournament.teams.module.scss";

import type { Route } from "./+types/tournament.teams";

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await requireOnboardedUser(request);
  const tournament = await requireTournament(params.tournamentId);

  const roster = await loadRoster(tournament);
  // Drafted the moment it's needed — this tab just shows/edits whatever the
  // next round already has, rather than requiring a first manual draft.
  await ensureFreshTeamDraft(tournament, await loadFinals(tournament), roster);
  const [skill, finals] = await Promise.all([
    loadSkill(tournament, roster),
    loadFinals(tournament),
  ]);
  // The live teams were balanced on skill blended with every map played so
  // far — show that same blended score here, not the pre-tournament rating,
  // so the numbers on screen match what actually drove the draft.
  const draftScoreOf = await loadDraftPool(tournament, roster, finals);

  const nameOf = (id: string) => {
    const u = roster.byId.get(id);
    return u ? (u.pubgName ?? u.displayName) : "Neznámý hráč";
  };

  const teams = finals.teams.map((team) => {
    const members = team.memberIds.map((id) => ({
      id,
      name: nameOf(id),
      avatarUrl: roster.byId.get(id)?.avatarUrl ?? null,
      score: draftScoreOf.get(id) ?? skill.byUserId.get(id)?.score ?? null,
    }));
    const scores = members.map((m) => m.score ?? 0);
    return {
      id: team.id,
      name: team.name,
      meanScore:
        members.length === 0
          ? 0
          : Math.round((scores.reduce((a, b) => a + b, 0) / members.length) * 10) / 10,
      members: members.sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
    };
  });

  const means = teams.filter((t) => t.members.length > 0).map((t) => t.meanScore);
  const fullSize = Math.max(0, ...teams.map((t) => t.members.length));

  // What the finals schedule needs drafted next — trio for rounds 1-2, duo for
  // 3-4, or null once all four team rounds are played (round 5 is solo).
  // Trio only kicks in once there are enough players (see `nextTeamRound`).
  const neededTeamRound = nextTeamRound(playedTeamRoundNos(finals), roster.players.length);
  const neededTeamSize = neededTeamRound?.teamSize ?? null;
  // Every round gets its own unique teams — once the live draft's round has
  // played, or the schedule has simply moved on to a different round, it's
  // spent and the next round needs a fresh one.
  const draftSpent =
    neededTeamRound !== null && tournament.settings.teamsDraftedForRound !== neededTeamRound.roundNo;

  return {
    isAdmin: user.isAdmin,
    teamSize: tournament.squadSize,
    neededTeamSize,
    draftSpent,
    confirmed: tournament.settings.teamsConfirmed === true,
    playerCount: roster.players.length,
    ratersDone: skill.ratersDone,
    totalRaters: skill.totalRaters,
    skills: skill.rows.map((row) => ({
      userId: row.userId,
      name: nameOf(row.userId),
      avatarUrl: row.user.avatarUrl,
      score: row.score,
      peerAverage: row.peerAverage,
      peerVotes: row.peerVotes,
      provisional: row.provisional,
    })),
    teams,
    spread:
      means.length > 1 ? Math.round((Math.max(...means) - Math.min(...means)) * 10) / 10 : 0,
    // Flagged to the admin: the roster did not divide evenly.
    shortTeams: teams
      .filter((t) => t.members.length > 0 && t.members.length < fullSize)
      .map((t) => ({ name: t.name, size: t.members.length })),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  await requireAdmin(request);
  const tournament = await requireTournament(params.tournamentId);
  const form = await request.formData();
  const intent = form.get("intent");
  const store = getStore();

  const locked = tournament.settings.teamsConfirmed === true;
  const mutatesTeams = intent === "generate" || intent === "swap" || intent === "clear";
  if (locked && mutatesTeams) {
    return data(
      { error: "Týmy jsou potvrzené. Nejdřív je odemkni." },
      { status: 400 },
    );
  }

  if (intent === "generate") {
    const roster = await loadRoster(tournament);
    if (roster.players.length < 2) {
      return data({ error: "Na losování jsou potřeba aspoň dva hráči." }, { status: 400 });
    }

    const finals = await loadFinals(tournament);
    const teamRound = nextTeamRound(playedTeamRoundNos(finals), roster.players.length);
    if (teamRound === null) {
      return data(
        { error: "Všechna týmová finálová kola jsou odehraná — zbývá jen sólo kolo." },
        { status: 400 },
      );
    }

    const draft = await redraftTeams(tournament, roster, finals, teamRound);

    return {
      notice: `Vylosováno ${withCount(draft.teams.length, "tým", "týmy", "týmů")} (${teamSizeLabel(
        teamRound.teamSize,
      )}). Rozdíl mezi nejsilnějším a nejslabším týmem je ${formatDecimal(draft.spread, 2)}.`,
    };
  }

  if (intent === "swap") {
    const a = String(form.get("playerA") ?? "");
    const b = String(form.get("playerB") ?? "");
    if (!a || !b || a === b) {
      return data({ error: "Vyber dva různé hráče." }, { status: 400 });
    }

    const teams = await store.listTeams(tournament.id);
    const teamOf = (id: string) => teams.find((t) => t.memberIds.includes(id));
    const teamA = teamOf(a);
    const teamB = teamOf(b);
    if (!teamA || !teamB) {
      return data({ error: "Oba hráči musí být v nějakém týmu." }, { status: 400 });
    }
    if (teamA.id === teamB.id) {
      return data({ error: "Ti dva už jsou ve stejném týmu." }, { status: 400 });
    }

    // replaceTeams rewrites the whole set, so swap in memory and write it back.
    await store.replaceTeams(
      tournament.id,
      teams.map((team) => ({
        name: team.name,
        memberIds: team.memberIds.map((id) => (id === a ? b : id === b ? a : id)),
      })),
    );
    return { notice: "Hráči prohozeni." };
  }

  if (intent === "confirm") {
    const teams = await store.listTeams(tournament.id);
    if (teams.length === 0) {
      return data({ error: "Nejdřív týmy vylosuj." }, { status: 400 });
    }
    await store.updateTournament(tournament.id, {
      settings: { ...tournament.settings, teamsConfirmed: true },
    });
    return { notice: "Týmy potvrzeny." };
  }

  if (intent === "unlock") {
    await store.updateTournament(tournament.id, {
      settings: { ...tournament.settings, teamsConfirmed: false },
    });
    return { notice: "Týmy odemčeny k úpravám." };
  }

  if (intent === "clear") {
    await store.replaceTeams(tournament.id, []);
    return { notice: "Týmy smazány." };
  }

  return data({ error: "Neznámá akce." }, { status: 400 });
}

type TeamView = Route.ComponentProps["loaderData"]["teams"][number];

/**
 * Manual swap: tap one player, then another on a different team. Submitting is
 * a normal form post, so the swap survives without JS once both are chosen.
 */
function SwapTool({
  teams,
  disabled,
}: {
  teams: TeamView[];
  disabled: boolean;
}) {
  const [picked, setPicked] = useState<string[]>([]);

  const toggle = (id: string) =>
    setPicked((current) =>
      current.includes(id)
        ? current.filter((p) => p !== id)
        : [...current, id].slice(-2),
    );

  const nameOf = (id: string) =>
    teams.flatMap((t) => t.members).find((m) => m.id === id)?.name ?? id;

  const [a, b] = picked;
  const sameTeam =
    a && b
      ? teams.some(
          (t) => t.members.some((m) => m.id === a) && t.members.some((m) => m.id === b),
        )
      : false;

  return (
    <Form method="post" className={styles.swapForm}>
      <input type="hidden" name="intent" value="swap" />
      <input type="hidden" name="playerA" value={a ?? ""} />
      <input type="hidden" name="playerB" value={b ?? ""} />

      <div className={styles.teamGrid}>
        {teams.map((team) => (
          <div key={team.id} className={styles.teamCard}>
            <div className={styles.teamCardHead}>
              <h3 className={styles.teamName}>{team.name}</h3>
              <span className={cn("tabular", styles.teamMean)}>
                ⌀ {formatDecimal(team.meanScore, 1)}
              </span>
            </div>
            <ul className={styles.memberList}>
              {team.members.map((member) => {
                const selected = picked.includes(member.id);
                return (
                  <li key={member.id}>
                    <button
                      type="button"
                      disabled={disabled}
                      aria-pressed={selected}
                      onClick={() => toggle(member.id)}
                      className={styles.swapPlayer}
                    >
                      <PlayerAvatar name={member.name} src={member.avatarUrl} size="sm" />
                      <span className={styles.swapPlayerName}>{member.name}</span>
                      <span className={cn("tabular", styles.swapPlayerScore)}>
                        {formatDecimal(member.score, 1)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {!disabled && picked.length > 0 ? (
        <div className={styles.swapBar}>
          <span className={styles.swapBarText}>
            {picked.length === 1 ? (
              <>
                Vybráno: <strong>{nameOf(a)}</strong>. Klepni na hráče z jiného týmu.
              </>
            ) : (
              <>
                Prohodit <strong>{nameOf(a)}</strong> ↔ <strong>{nameOf(b)}</strong>
              </>
            )}
          </span>
          <div className={styles.swapBarActions}>
            <Button type="button" variant="ghost" onClick={() => setPicked([])}>
              <X /> Zrušit výběr
            </Button>
            <Button type="submit" disabled={disabled || picked.length < 2 || sameTeam}>
              <ArrowLeftRight />
              {sameTeam ? "Stejný tým" : "Prohodit"}
            </Button>
          </div>
        </div>
      ) : null}
    </Form>
  );
}

export default function TournamentTeams({ loaderData, actionData }: Route.ComponentProps) {
  const {
    isAdmin,
    teamSize,
    neededTeamSize,
    draftSpent,
    confirmed,
    playerCount,
    ratersDone,
    totalRaters,
    skills,
    teams,
    spread,
    shortTeams,
  } = loaderData;
  const error = actionData && "error" in actionData ? actionData.error : null;
  const notice = actionData && "notice" in actionData ? actionData.notice : null;
  // `replaceTeams` deletes then re-inserts non-atomically — two redraft
  // submissions landing a few milliseconds apart (an impatient double-click,
  // or the quick shuffle button on a round card firing alongside this form)
  // can both succeed and leave duplicate teams behind. Disabling every
  // mutating control while a submission is still in flight is what actually
  // prevents that, not just fixing the one page that already got hit.
  const submitting = useNavigation().state !== "idle";
  const hasTeams = teams.length > 0;
  // The live draft can't be reused for the next round either because the
  // format changed (round 3 needs duo but trio teams are still drafted) or
  // because this exact draft already produced a result — every round gets
  // its own unique teams.
  const needsRedraft =
    hasTeams && neededTeamSize !== null && (teamSize !== neededTeamSize || draftSpent);
  // All four team rounds are played — round 5 is solo, nothing left to draft.
  const noMoreDrafting = neededTeamSize === null;

  return (
    <div className={styles.page}>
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

      <StatRow>
        <Stat label="Hráčů" value={playerCount} />
        <Stat
          label="Týmů"
          value={teams.length || "—"}
          sub={hasTeams ? teamSizeLabel(teamSize) : "zatím nevylosováno"}
        />
        <Stat
          label="Rozdíl týmů"
          value={teams.length > 1 ? formatDecimal(spread, 2) : "—"}
          sub={teams.length > 1 ? "méně je vyrovnanější" : "uvidíš po losování"}
        />
        <Stat
          label="Ohodnotilo"
          value={`${ratersDone}/${totalRaters}`}
          sub="hráčů dokončilo"
        />
      </StatRow>

      {/* The admin's single action on this screen. */}
      {isAdmin ? (
        confirmed ? (
          <PrimaryPanel
            title="Týmy jsou potvrzené"
            description={
              needsRedraft
                ? "Pro další kolo potřebuješ nové týmy — nejdřív tyhle odemkni."
                : "Nikdo s nimi už nehýbe. Pokud je potřeba ještě něco upravit, odemkni je."
            }
          >
            <Form method="post">
              <Button
                type="submit"
                name="intent"
                value="unlock"
                size="lg"
                variant="outline"
                disabled={submitting}
              >
                <Lock /> Odemknout k úpravám
              </Button>
            </Form>
          </PrimaryPanel>
        ) : noMoreDrafting ? (
          <PrimaryPanel
            title="Týmová kola finále jsou odehraná"
            description="Zbývá jen sólo rozhodující kolo — tam týmy nejsou potřeba."
          />
        ) : (
          <PrimaryPanel
            tone="accent"
            title={
              needsRedraft
                ? `Další kolo potřebuje nové ${teamSizeLabel(neededTeamSize!).toLowerCase()} týmy`
                : hasTeams
                  ? "Zkontroluj a potvrď týmy"
                  : `Vylosuj ${teamSizeLabel(neededTeamSize!).toLowerCase()} týmy`
            }
            description={
              needsRedraft
                ? teamSize !== neededTeamSize
                  ? `Aktuální týmy jsou ${teamSizeLabel(teamSize).toLowerCase()} — další finálové kolo je na ${teamSizeLabel(neededTeamSize!).toLowerCase()}. Přelosuj.`
                  : "Tyhle týmy už odehrály svoje kolo — každé kolo má vlastní losování, přelosuj pro další."
                : hasTeams
                  ? "Můžeš losovat znovu, prohodit jednotlivé hráče, nebo rozdělení potvrdit."
                  : "Velikost týmu určuje finálový rozpis sám — hráči se seřadí podle skill score, dvojice se tvoří nejsilnější s nejslabším, trojice snake draftem s dorovnáváním."
            }
          >
            <div className={styles.panelBody}>
              <Form method="post" className={styles.generateForm}>
                <input type="hidden" name="intent" value="generate" />
                <div className={styles.generateActions}>
                  <Button
                    type="submit"
                    size="lg"
                    disabled={playerCount < 2 || submitting}
                    className={styles.bigButton}
                  >
                    <Shuffle />{" "}
                    {needsRedraft
                      ? `Vylosovat ${teamSizeLabel(neededTeamSize!).toLowerCase()}`
                      : hasTeams
                        ? "Losovat znovu"
                        : `Vylosovat ${teamSizeLabel(neededTeamSize!).toLowerCase()}`}
                  </Button>
                </div>
              </Form>

              {hasTeams && !needsRedraft ? (
                <div className={styles.confirmRow}>
                  <Form method="post">
                    <Button type="submit" name="intent" value="confirm" size="lg" disabled={submitting}>
                      <CheckCircle2 /> Potvrdit týmy
                    </Button>
                  </Form>

                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="ghost" size="lg" disabled={submitting}>
                        <Trash2 /> Smazat týmy
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Smazat týmy?</DialogTitle>
                        <DialogDescription>
                          Zmizí všech {withCount(teams.length, "tým", "týmy", "týmů")}. Už
                          zapsané finálové výsledky zůstanou — ty na živém rozdělení týmů
                          nezávisí.
                        </DialogDescription>
                      </DialogHeader>
                      <DialogFooter>
                        <DialogClose asChild>
                          <Button variant="ghost">Zrušit</Button>
                        </DialogClose>
                        <Form method="post">
                          <Button
                            type="submit"
                            name="intent"
                            value="clear"
                            variant="destructive"
                            disabled={submitting}
                          >
                            Smazat
                          </Button>
                        </Form>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
              ) : null}

              {ratersDone < totalRaters ? (
                <p className={styles.ratersNote}>
                  Zatím dohodnotilo {ratersDone} z {totalRaters} hráčů. Losovat můžeš
                  i tak — kdo nemá hlasy, počítá se podle vlastního hodnocení.
                </p>
              ) : null}
            </div>
          </PrimaryPanel>
        )
      ) : null}

      {shortTeams.length > 0 ? (
        <Alert>
          <AlertTriangle size={16} />
          <AlertDescription>
            Počet hráčů nevyšel beze zbytku —{" "}
            {shortTeams
              .map((t) => `${t.name} má jen ${withCount(t.size, "hráče", "hráče", "hráčů")}`)
              .join(", ")}
            .
          </AlertDescription>
        </Alert>
      ) : null}

      <section>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>
            <Users size={20} className={styles.sectionTitleIcon} /> Týmy
          </h2>
          {hasTeams && isAdmin && !confirmed ? (
            <p className={styles.sectionHint}>Klepni na dva hráče z různých týmů a prohoď je.</p>
          ) : null}
        </div>

        {!hasTeams ? (
          <EmptyState title="Zatím žádné týmy">
            {isAdmin
              ? "Klepni výš na losování."
              : "Jakmile bude hodnocení hotové, týmy vylosuje admin."}
          </EmptyState>
        ) : isAdmin ? (
          <SwapTool teams={teams} disabled={confirmed || submitting} />
        ) : (
          <div className={styles.teamGrid}>
            {teams.map((team) => (
              <div key={team.id} className={styles.teamCard}>
                <div className={styles.teamCardHead}>
                  <h3 className={styles.teamName}>{team.name}</h3>
                  <span className={cn("tabular", styles.teamMean)}>
                    ⌀ {formatDecimal(team.meanScore, 1)}
                  </span>
                </div>
                <ul className={styles.memberList}>
                  {team.members.map((member) => (
                    <li key={member.id} className={styles.memberRow}>
                      <PlayerChip
                        name={member.name}
                        avatarUrl={member.avatarUrl}
                        size="sm"
                      />
                      {member.score === null ? null : <ScoreBadge score={member.score} />}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Skill score</CardTitle>
          <CardDescription>
            Průměr hodnocení od ostatních hráčů na stupnici 1–5. Dokud tě nikdo
            neohodnotí, startuješ na neutrální 3.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {skills.length === 0 ? (
            <EmptyState title="Zatím tu nikdo není" />
          ) : (
            <div className={styles.tableScroll}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Hráč</TableHead>
                    <TableHead className={styles.right}>Skill score</TableHead>
                    <TableHead className={styles.right}>Úroveň</TableHead>
                    <TableHead className={styles.right}>Od ostatních</TableHead>
                    <TableHead className={styles.right}>Hlasů</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {skills.map((row) => (
                    <TableRow key={row.userId}>
                      <TableCell>
                        <PlayerChip
                          name={row.name}
                          avatarUrl={row.avatarUrl}
                          size="sm"
                          sub={row.provisional ? "zatím bez údajů" : undefined}
                        />
                      </TableCell>
                      <TableCell className={cn("tabular", styles.right, styles.scoreCell)}>
                        {formatDecimal(row.score, 1)}
                      </TableCell>
                      <TableCell className={styles.right}>
                        <ScoreBadge score={row.score} />
                      </TableCell>
                      <TableCell className={cn("tabular", styles.right, styles.mutedCell)}>
                        {formatDecimal(row.peerAverage, 1)}
                      </TableCell>
                      <TableCell className={cn("tabular", styles.right, styles.mutedCell)}>
                        {row.peerVotes}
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
