import { useState } from "react";
import { Check, Crown, Map as MapIcon } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar";
import { Badge } from "~/components/ui/badge";
import { Card } from "~/components/ui/card";
import { useT } from "~/lib/i18n";
import { cn } from "~/lib/utils";
import { PHASE_LABELS, PHASE_ORDER, phaseLabel, type Phase } from "~/lib/phases";
import { rank, rankForScore } from "~/lib/skill";
import styles from "./app-ui.module.scss";

export function RankBadge({
  value,
  className,
}: {
  value: number | null | undefined;
  className?: string;
}) {
  const t = useT();
  const r = value === null || value === undefined ? undefined : rank(value);
  if (!r) {
    return (
      <Badge variant="outline" data-rank="none" className={cn(styles.rankBadge, className)}>
        {t("Bez hodnocení")}
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      title={t(r.blurb)}
      data-rank={r.value}
      className={cn(styles.rankBadge, className)}
    >
      {t(r.label)}
    </Badge>
  );
}

/** The rank a fractional skill score lands closest to. */
export function ScoreBadge({ score }: { score: number }) {
  return <RankBadge value={rankForScore(score).value} />;
}

/**
 * A map's thumbnail from `public/maps/<name>.png`, lowercased. Falls back to a
 * plain icon rather than a broken image — not every map in `PUBG_MAPS` has
 * artwork yet, and official PUBG map art is Krafton's, so this app only ever
 * ships whatever's actually been dropped in `public/maps`.
 */
const MAP_THUMB_ICON_SIZE = { sm: 14, default: 18, lg: 32, xl: 44, full: 64 } as const;

/** Tried in order per map, since whoever drops in art doesn't always export the same format. */
const MAP_THUMB_EXTENSIONS = ["png", "webp", "jpg", "jpeg"] as const;

export function MapThumb({
  map,
  size = "default",
  className,
}: {
  map: string;
  size?: keyof typeof MAP_THUMB_ICON_SIZE;
  className?: string;
}) {
  const [extIndex, setExtIndex] = useState(0);

  if (extIndex >= MAP_THUMB_EXTENSIONS.length) {
    return (
      <span className={cn(styles.mapThumbFallback, className)} data-size={size}>
        <MapIcon size={MAP_THUMB_ICON_SIZE[size]} />
      </span>
    );
  }

  return (
    <img
      src={`/maps/${map.toLowerCase()}.${MAP_THUMB_EXTENSIONS[extIndex]}`}
      alt={map}
      onError={() => setExtIndex((i) => i + 1)}
      className={cn(styles.mapThumb, className)}
      data-size={size}
    />
  );
}

export function PlayerAvatar({
  name,
  src,
  size = "default",
}: {
  name: string;
  src?: string | null;
  size?: "sm" | "default" | "lg";
}) {
  return (
    <Avatar size={size}>
      {src ? <AvatarImage src={src} alt="" /> : null}
      <AvatarFallback className={styles.fallbackText}>
        {name.slice(0, 2).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

export function PlayerChip({
  name,
  avatarUrl,
  sub,
  trailing,
  size = "default",
}: {
  name: string;
  avatarUrl?: string | null;
  sub?: React.ReactNode;
  trailing?: React.ReactNode;
  size?: "sm" | "default";
}) {
  return (
    <span className={styles.chip}>
      <PlayerAvatar name={name} src={avatarUrl} size={size === "sm" ? "sm" : "default"} />
      <span className={styles.chipBody}>
        <span className={styles.chipName} data-size={size}>
          {name}
        </span>
        {sub ? <span className={styles.chipSub}>{sub}</span> : null}
      </span>
      {trailing}
    </span>
  );
}

export function Stat({
  label,
  value,
  sub,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
}) {
  return (
    <div className={styles.stat}>
      <div className={styles.statLabel}>{label}</div>
      <div className={cn("tabular", styles.statValue)}>{value}</div>
      {sub ? <div className={styles.statSub}>{sub}</div> : null}
    </div>
  );
}

/**
 * Groups Stats into a single panel. The 1px gap over a border-coloured
 * background draws the dividers, which beats a `divide-x` border because it
 * stays correct when the grid wraps to two columns on mobile.
 */
export function StatRow({
  children,
  cols = 4,
}: {
  children: React.ReactNode;
  cols?: 2 | 3 | 4;
}) {
  return (
    <Card className={styles.statRow} style={{ "--card-spacing": "0px" } as React.CSSProperties}>
      <div className={styles.statRowGrid} data-cols={cols}>
        {children}
      </div>
    </Card>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className={styles.emptyState}>
      <p className={styles.emptyTitle}>{title}</p>
      {children ? <div className={styles.emptyBody}>{children}</div> : null}
      {action ? <div className={styles.emptyAction}>{action}</div> : null}
    </div>
  );
}

export function PhasePill({ phase }: { phase: string }) {
  const t = useT();
  return (
    <Badge variant="outline" className={styles.phasePill}>
      <span className={styles.phaseDot} />
      {t(phaseLabel(phase))}
    </Badge>
  );
}

/**
 * Horizontal walk through the tournament phases, highlighting where we are.
 *
 * Phases off the main track (`solo`) render as a single standalone marker so the
 * track never silently drops the player's current position.
 */
export function PhaseTrack({
  phase,
  orientation = "horizontal",
}: {
  phase: string;
  /** "vertical" stacks the steps top to bottom, for a side column. */
  orientation?: "horizontal" | "vertical";
}) {
  const t = useT();
  const currentIndex = PHASE_ORDER.indexOf(phase as (typeof PHASE_ORDER)[number]);
  const offTrack = currentIndex === -1;

  return (
    <ol className={styles.phaseTrack} data-orientation={orientation}>
      {offTrack ? (
        <li>
          <span className={styles.phaseOffTrack}>{t(phaseLabel(phase))}</span>
        </li>
      ) : null}
      {PHASE_ORDER.map((p, index) => {
        const state =
          offTrack || index > currentIndex
            ? "todo"
            : index < currentIndex
              ? "done"
              : "current";
        // The line into this step is "filled" once the step before it is done;
        // the line out of it is "filled" only once this step itself is done.
        const leadFilled = !offTrack && index > 0 && index <= currentIndex;
        const trailFilled = !offTrack && index < currentIndex;
        return (
          <li key={p} className={styles.phaseStep} data-state={state} data-trail={trailFilled}>
            <span
              className={styles.phaseMarkerWrap}
              data-lead={leadFilled}
              data-trail={trailFilled}
            >
              <span className={styles.phaseMarker} data-state={state}>
                {state === "done" ? <Check size={orientation === "vertical" ? 14 : 18} /> : index + 1}
              </span>
            </span>
            <span className={styles.phaseLabel} data-state={state}>
              {t(PHASE_LABELS[p as Phase])}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Rank medal colouring for the first three rows of a scoreboard. */
export function RankCell({ rank }: { rank: number }) {
  const place = rank <= 3 ? String(rank) : "other";
  return (
    <span className={cn("tabular", styles.rankCell)} data-place={place}>
      {rank}
    </span>
  );
}

export type PodiumPlace = {
  rank: 1 | 2 | 3;
  name: string;
  avatarUrl: string | null;
  points: number;
};

/**
 * The top three once a tournament is over — winner centered and biggest,
 * same medal colours as `RankCell`. A field with fewer than three players
 * just leaves third (or second) out rather than rendering an empty slot.
 */
export function ChampionPodium({ places }: { places: readonly PodiumPlace[] }) {
  const byRank = new Map(places.map((p) => [p.rank, p]));

  return (
    <div className={styles.podium}>
      {([2, 1, 3] as const).map((r) => {
        const place = byRank.get(r);
        if (!place) return null;
        return (
          <div key={r} className={styles.podiumPlace} data-place={r}>
            {r === 1 ? <Crown size={20} className={styles.podiumCrown} /> : null}
            <PlayerAvatar name={place.name} src={place.avatarUrl} size={r === 1 ? "lg" : "default"} />
            <span className={styles.podiumRank}>{r}.</span>
            <span className={styles.podiumName}>{place.name}</span>
            <span className={cn("tabular", styles.podiumPoints)}>{place.points} b.</span>
          </div>
        );
      })}
    </div>
  );
}

export function PageTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className={styles.pageTitle}>
      <div>
        <h1 className={styles.pageTitleHeading}>{title}</h1>
        {description ? <p className={styles.pageTitleDescription}>{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/**
 * The single thing this screen is asking of you, set apart from everything else.
 * One per screen — that is the point.
 */
export function PrimaryPanel({
  title,
  description,
  children,
  tone = "default",
}: {
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  tone?: "default" | "accent";
}) {
  return (
    <section className={styles.primaryPanel} data-tone={tone}>
      <h2 className={styles.primaryPanelTitle}>{title}</h2>
      {description ? <p className={styles.primaryPanelDescription}>{description}</p> : null}
      {children ? <div className={styles.primaryPanelBody}>{children}</div> : null}
    </section>
  );
}

/** Labelled progress bar — "8/12 hráčů dokončilo hodnocení". */
export function ProgressMeter({
  label,
  done,
  total,
  sub,
}: {
  label: React.ReactNode;
  done: number;
  total: number;
  sub?: React.ReactNode;
}) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div>
      <div className={styles.progressMeterHead}>
        <span className={styles.progressMeterLabel}>{label}</span>
        <span className={cn("tabular", styles.progressMeterCount)}>
          {done}/{total}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={done}
        aria-valuemin={0}
        aria-valuemax={total}
        className={styles.progressMeterTrack}
      >
        <div className={styles.progressMeterFill} style={{ width: `${pct}%` }} />
      </div>
      {sub ? <p className={styles.progressMeterSub}>{sub}</p> : null}
    </div>
  );
}
