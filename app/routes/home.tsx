import { ArrowRight, Plus, Trophy, Users } from "lucide-react";
import { Link } from "react-router";

import { EmptyState, PageTitle, PhasePill } from "~/components/app-ui";
import { Button } from "~/components/ui/button";
import { loadFinals, loadRoster } from "~/lib/boards.server";
import { playerName } from "~/lib/format";
import { PHASE_ACTIONS } from "~/lib/phases";
import { requireOnboardedUser } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";
import { teamSizeLabel } from "~/lib/skill";
import { suggestedTeamSize } from "~/lib/tournament";
import { cn } from "~/lib/utils";
import styles from "./home.module.scss";

import type { Route } from "./+types/home";

export function meta() {
  return [{ title: "Turnaje · PUBG LAN" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireOnboardedUser(request);
  const store = getStore();
  const tournaments = await store.listTournaments();

  const withCounts = await Promise.all(
    tournaments.map(async (tournament) => {
      const registrations = await store.listRegistrations(tournament.id);

      // Only a finished tournament has a winner to show — skip the extra
      // lookups for every other one still in progress.
      let winner: string | null = null;
      if (tournament.phase === "complete") {
        const [roster, finals] = await Promise.all([
          loadRoster(tournament),
          loadFinals(tournament),
        ]);
        const top = finals.table[0];
        winner = top ? playerName(roster.byId.get(top.entityId)) : null;
      }

      // Before the draft, show the size the roster will actually draft into
      // rather than the admin's creation-time guess — otherwise a lobby that
      // has since grown past the trio threshold keeps showing "Duo" until
      // someone visits the Teams tab.
      const teamSize =
        tournament.phase === "registration" || tournament.phase === "ranking"
          ? suggestedTeamSize(registrations.length)
          : tournament.squadSize;

      return {
        ...tournament,
        playerCount: registrations.length,
        teamSize,
        joined: registrations.some((r) => r.userId === user.id),
        winner,
      };
    }),
  );

  return { tournaments: withCounts, isAdmin: user.isAdmin };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { tournaments, isAdmin } = loaderData;

  return (
    <>
      <PageTitle
        title="Turnaje"
        description="Vyber si večer a skoč do lobby."
        action={
          isAdmin ? (
            <Button asChild size="lg">
              <Link to="/admin">
                <Plus /> Nový turnaj
              </Link>
            </Button>
          ) : null
        }
      />

      {tournaments.length === 0 ? (
        <EmptyState
          title="Zatím tu není žádný turnaj"
          action={
            isAdmin ? (
              <Button asChild size="lg">
                <Link to="/admin">
                  <Plus /> Vytvořit turnaj
                </Link>
              </Button>
            ) : null
          }
        >
          {isAdmin
            ? "Vytvoř ho v administraci a hráči se můžou začít přidávat."
            : "Než se budeš moct přidat, musí nějaký vytvořit admin."}
        </EmptyState>
      ) : (
        <ul className={styles.list}>
          {tournaments.map((tournament) => (
            <li key={tournament.id}>
              <Link to={`/t/${tournament.id}`} className={styles.row}>
                <div className={styles.body}>
                  <div className={styles.headline}>
                    <h2 className={styles.name}>{tournament.name}</h2>
                    <PhasePill phase={tournament.phase} />
                    {tournament.joined ? (
                      <span className={styles.joined}>jsi přihlášený</span>
                    ) : null}
                  </div>
                  {tournament.phase === "complete" && tournament.winner ? (
                    <p className={styles.winnerLine}>
                      <Trophy size={15} /> Vyhrál {tournament.winner} — turnaj skončil
                    </p>
                  ) : (
                    <p className={styles.action}>{PHASE_ACTIONS[tournament.phase]}</p>
                  )}
                  <p className={cn("tabular", styles.meta)}>
                    <span className={styles.metaItem}>
                      <Users size={16} />
                      {tournament.playerCount}/{tournament.maxPlayers} hráčů
                    </span>
                    <span>{teamSizeLabel(tournament.teamSize)}</span>
                  </p>
                </div>
                <ArrowRight size={20} className={styles.arrow} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
