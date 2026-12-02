import type { Phase } from "./store/types";

/**
 * The track every tournament walks: players gather in the lobby, the admin
 * closes registration, everyone grades everyone else, the draft produces
 * balanced teams, and the teams play the finals.
 *
 * `solo` is deliberately not on this track. Optional solo rounds can still be
 * run and scored at any point (they have their own screen and standings), but
 * they no longer feed the skill rating, so they are not a step the tournament
 * has to pass through.
 */
export const PHASE_ORDER = [
  "registration",
  "ranking",
  "teams",
  "finals",
  "complete",
] as const satisfies readonly Phase[];

export const PHASE_LABELS: Record<Phase, string> = {
  registration: "Lobby",
  solo: "Sólo kola",
  ranking: "Hodnocení",
  teams: "Týmová kola",
  finals: "Sólo finále",
  complete: "Souhrn",
};

/** The one thing that should happen next, shown as the headline on each screen. */
export const PHASE_ACTIONS: Record<Phase, string> = {
  registration: "Čekáme na hráče",
  solo: "Zapisují se výsledky sólo kol",
  ranking: "Ohodnoť ostatní hráče",
  teams: "Hrají se týmová kola finále",
  finals: "Hraje se sólo finále",
  complete: "Turnaj skončil",
};

/** Tolerant lookup for callers holding a plain string rather than a Phase. */
export function phaseLabel(phase: string): string {
  return (PHASE_LABELS as Record<string, string>)[phase] ?? phase;
}

/** Peer rating is open from the moment registration closes until the draft. */
export function isRatingOpen(phase: Phase): boolean {
  return phase === "ranking";
}

/** Players may join or leave only while the lobby is open. */
export function isLobbyOpen(phase: Phase): boolean {
  return phase === "registration";
}

export type { Phase };
