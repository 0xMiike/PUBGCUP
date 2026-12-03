import { DatabaseZap, KeyRound, Plus, Shield, ShieldOff, Trash2 } from "lucide-react";
import { Form, Link, data } from "react-router";

import { PageTitle, PhasePill, PlayerChip } from "~/components/app-ui";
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
import { appOrigin } from "~/lib/env.server";
import { playerName } from "~/lib/format";
import { PHASE_LABELS } from "~/lib/phases";
import { requireAdmin } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";
import { teamSizeLabel } from "~/lib/skill";
import { PHASES, type Phase } from "~/lib/store/types";
import { cn } from "~/lib/utils";
import { useActionToast } from "~/lib/use-action-toast";
import { PAIRING_TTL_MS } from "./auth.pair";
import styles from "./admin.module.scss";

import type { Route } from "./+types/admin";

export function meta() {
  return [{ title: "Administrace · PUBG LAN" }];
}

/** Trio by default; both are still adjustable — squad size on the draft screen,
 * max players by an admin asking for it directly in the data for now. */
const DEFAULT_SQUAD_SIZE = 3;
const DEFAULT_MAX_PLAYERS = 20;

/** Typed by hand to confirm wiping the database — a stray click can't do it. */
const FLUSH_CONFIRM_WORD = "SMAZAT";

export async function loader({ request }: Route.LoaderArgs) {
  const admin = await requireAdmin(request);
  const store = getStore();
  const [tournaments, users] = await Promise.all([store.listTournaments(), store.listUsers()]);

  const withCounts = await Promise.all(
    tournaments.map(async (tournament) => ({
      ...tournament,
      playerCount: (await store.listRegistrations(tournament.id)).length,
    })),
  );

  return { tournaments: withCounts, users, adminId: admin.id };
}

function isPhase(value: unknown): value is Phase {
  return typeof value === "string" && (PHASES as readonly string[]).includes(value);
}

export async function action({ request }: Route.ActionArgs) {
  const admin = await requireAdmin(request);
  const form = await request.formData();
  const intent = form.get("intent");
  const store = getStore();

  if (intent === "create") {
    const name = String(form.get("name") ?? "").trim();

    if (name.length < 2) {
      return data({ error: "Zadej turnaji jméno." }, { status: 400 });
    }

    const tournament = await store.createTournament({
      name,
      squadSize: DEFAULT_SQUAD_SIZE,
      maxPlayers: DEFAULT_MAX_PLAYERS,
      createdBy: admin.id,
    });
    return { notice: `Turnaj „${tournament.name}“ vytvořen.` };
  }

  if (intent === "phase") {
    const tournamentId = String(form.get("tournamentId") ?? "");
    const phase = form.get("phase");
    if (!isPhase(phase)) {
      return data({ error: "Neznámá fáze." }, { status: 400 });
    }
    await store.updateTournament(tournamentId, { phase });
    return { notice: `Přepnuto na fázi: ${PHASE_LABELS[phase]}.` };
  }

  if (intent === "delete-tournament") {
    const tournamentId = String(form.get("tournamentId") ?? "");
    const tournament = await store.getTournament(tournamentId);
    if (!tournament) return data({ error: "Takový turnaj neexistuje." }, { status: 404 });

    await store.deleteTournament(tournamentId);
    return { notice: `Turnaj „${tournament.name}“ smazán.` };
  }

  if (intent === "flush-db") {
    if (String(form.get("confirm") ?? "").trim() !== FLUSH_CONFIRM_WORD) {
      return data(
        { error: `Pro smazání databáze napiš do pole „${FLUSH_CONFIRM_WORD}“.` },
        { status: 400 },
      );
    }
    await store.flushAll(admin.id);
    return { notice: "Databáze smazána — zůstal jen tvůj admin účet." };
  }

  if (intent === "mint-pairing") {
    const userId = String(form.get("userId") ?? "");
    const target = await store.getUser(userId);
    if (!target) return data({ error: "Takový hráč neexistuje." }, { status: 404 });

    // Same mechanism as the self-service "přihlásit na jiném zařízení" flow —
    // an admin can mint it on a player's behalf when they're locked out.
    const pairing = await store.createPairing(userId, PAIRING_TTL_MS);
    return {
      notice: `Kód pro ${target.displayName} vygenerován.`,
      mintedCode: {
        displayName: target.displayName,
        code: pairing.code,
        claimUrl: `${appOrigin(request)}/auth/claim?code=${pairing.code}`,
        expiresAt: pairing.expiresAt,
      },
    };
  }

  if (intent === "toggle-admin") {
    const userId = String(form.get("userId") ?? "");
    if (userId === admin.id) {
      return data({ error: "Nemůžeš si odebrat vlastní admin práva." }, { status: 400 });
    }
    const target = await store.getUser(userId);
    if (!target) return data({ error: "Takový hráč neexistuje." }, { status: 404 });

    await store.updateUser(userId, { isAdmin: !target.isAdmin });
    return {
      notice: target.isAdmin
        ? `${target.displayName} už není admin.`
        : `${target.displayName} je teď admin.`,
    };
  }

  return data({ error: "Neznámá akce." }, { status: 400 });
}

export default function Admin({ loaderData, actionData }: Route.ComponentProps) {
  const { tournaments, users, adminId } = loaderData;
  useActionToast(actionData);
  const mintedCode = actionData && "mintedCode" in actionData ? actionData.mintedCode : undefined;

  return (
    <>
      <PageTitle
        title="Administrace"
        description="Vytvoř turnaj, posouvej ho fázemi a rozdávej admin práva."
      />


      <div className={styles.stack}>
        <Card>
          <CardHeader>
            <CardTitle>Nový turnaj</CardTitle>
            <CardDescription>
              Velikost týmu i max. počet hráčů se dají doladit později — teď
              stačí jméno.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form method="post" className={styles.createForm}>
              <input type="hidden" name="intent" value="create" />
              <div>
                <Label htmlFor="name">Název</Label>
                <Input id="name" name="name" required placeholder="LAN Night #1" />
              </div>
              <Button type="submit">
                <Plus /> Vytvořit
              </Button>
            </Form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Turnaje</CardTitle>
            <CardDescription>
              Fáze určují, co hráči můžou dělat. Normálně je posouvají tlačítka
              v turnaji; tady je můžeš přepnout ručně, třeba vrátit zpět do lobby.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {tournaments.length === 0 ? (
              <p className={styles.empty}>Zatím nic nevytvořeno.</p>
            ) : (
              <ul className={styles.tournamentList}>
                {tournaments.map((tournament) => (
                  <li key={tournament.id} className={styles.tournamentRow}>
                    <div className={styles.tournamentName}>
                      <Link to={`/t/${tournament.id}`} className={styles.tournamentLink}>
                        {tournament.name}
                      </Link>
                      <p className={cn("tabular", styles.tournamentMeta)}>
                        {tournament.playerCount}/{tournament.maxPlayers} hráčů ·{" "}
                        {teamSizeLabel(tournament.squadSize).toLowerCase()}
                      </p>
                    </div>
                    <PhasePill phase={tournament.phase} />
                    <Form method="post" className={styles.phaseForm}>
                      <input type="hidden" name="intent" value="phase" />
                      <input type="hidden" name="tournamentId" value={tournament.id} />
                      <Select name="phase" defaultValue={tournament.phase}>
                        <SelectTrigger className={styles.phaseSelect}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PHASES.map((phase) => (
                            <SelectItem key={phase} value={phase}>
                              {PHASE_LABELS[phase]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button type="submit" variant="secondary" size="sm">
                        Nastavit fázi
                      </Button>
                    </Form>
                    <Form
                      method="post"
                      onSubmit={(event) => {
                        if (
                          !confirm(
                            `Smazat turnaj „${tournament.name}“? Smažou se i všechny přihlášky, výsledky a týmy. Tohle nejde vzít zpět.`,
                          )
                        ) {
                          event.preventDefault();
                        }
                      }}
                    >
                      <input type="hidden" name="intent" value="delete-tournament" />
                      <input type="hidden" name="tournamentId" value={tournament.id} />
                      <Button type="submit" variant="destructive" size="sm">
                        <Trash2 /> Smazat
                      </Button>
                    </Form>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Hráči</CardTitle>
            <CardDescription>
              Všichni, kdo se kdy přihlásili. První účet, který se přihlásil, se
              stal prvním adminem. Ztracený přístup řeší tlačítko „Kód“ — vygeneruje
              jednorázový přihlašovací kód, stejný jako si hráč sám vytváří v menu.
            </CardDescription>
          </CardHeader>
          <CardContent className={styles.usersScroll}>
            {mintedCode ? (
              <Alert className={styles.mintedCode}>
                <AlertDescription className={styles.mintedCodeBody}>
                  <p>
                    Jednorázový kód pro <strong>{mintedCode.displayName}</strong>:
                  </p>
                  <p className={cn("tabular", styles.mintedCodeValue)}>{mintedCode.code}</p>
                  <p className={styles.mintedCodeMeta}>
                    {mintedCode.claimUrl} · vyprší v{" "}
                    {new Date(mintedCode.expiresAt).toLocaleTimeString("cs-CZ", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </AlertDescription>
              </Alert>
            ) : null}

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Hráč</TableHead>
                  <TableHead className={styles.right}>Akce</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <PlayerChip
                        name={playerName(user)}
                        avatarUrl={user.avatarUrl}
                        size="sm"
                        sub={
                          user.onboardedAt
                            ? undefined
                            : "nedokončil úvodní dotazník"
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <div className={styles.actions}>
                        <Form method="post" className={styles.inlineForm}>
                          <input type="hidden" name="intent" value="mint-pairing" />
                          <input type="hidden" name="userId" value={user.id} />
                          <Button type="submit" size="sm" variant="outline">
                            <KeyRound /> Kód
                          </Button>
                        </Form>
                        <Form method="post" className={styles.inlineForm}>
                          <input type="hidden" name="intent" value="toggle-admin" />
                          <input type="hidden" name="userId" value={user.id} />
                          <Button
                            type="submit"
                            size="sm"
                            variant={user.isAdmin ? "secondary" : "ghost"}
                            disabled={user.id === adminId}
                            title={
                              user.id === adminId
                                ? "Vlastní admin práva měnit nemůžeš"
                                : undefined
                            }
                          >
                            {user.isAdmin ? <Shield /> : <ShieldOff />}
                            {user.isAdmin ? "Admin" : "Hráč"}
                          </Button>
                        </Form>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className={styles.dangerCard}>
          <CardHeader>
            <CardTitle className={styles.dangerTitle}>
              <DatabaseZap size={20} /> Smazat celou databázi
            </CardTitle>
            <CardDescription>
              Smaže všechny turnaje, kola, týmy, výsledky, hodnocení a všechny
              hráčské účty. Zůstane jen tvůj admin účet. Tohle nejde vzít zpět.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form
              method="post"
              className={styles.createForm}
              onSubmit={(event) => {
                if (!confirm("Opravdu smazat celou databázi? Tohle nejde vzít zpět.")) {
                  event.preventDefault();
                }
              }}
            >
              <input type="hidden" name="intent" value="flush-db" />
              <div>
                <Label htmlFor="flush-confirm">
                  Pro potvrzení napiš {FLUSH_CONFIRM_WORD}
                </Label>
                <Input
                  id="flush-confirm"
                  name="confirm"
                  required
                  autoComplete="off"
                  placeholder={FLUSH_CONFIRM_WORD}
                />
              </div>
              <Button type="submit" variant="destructive">
                <Trash2 /> Smazat databázi
              </Button>
            </Form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
