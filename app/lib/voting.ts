/**
 * Round-vote tallying — no server, DB or network imports.
 */

export type VoteCount = { choice: string; count: number };

/**
 * Count votes per choice, highest first. Ties break alphabetically so the
 * result is deterministic rather than depending on array order.
 */
export function tallyVotes(choices: readonly string[]): VoteCount[] {
  const counts = new Map<string, number>();
  for (const choice of choices) {
    counts.set(choice, (counts.get(choice) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([choice, count]) => ({ choice, count }))
    .sort((a, b) => b.count - a.count || a.choice.localeCompare(b.choice));
}

/** The leading choice, or null when nobody has voted yet. */
export function leadingChoice(tally: readonly VoteCount[]): string | null {
  return tally[0]?.choice ?? null;
}
