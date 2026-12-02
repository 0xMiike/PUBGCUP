import { useId, useState } from "react";

import { cn } from "~/lib/utils";
import styles from "./hero.module.scss";

/**
 * Original hero artwork — a dusk drop-zone scene drawn as inline SVG.
 *
 * Deliberately not a bitmap: it stays sharp at any width, costs no network
 * request, and needs no CSP exception on Workers.
 *
 * To use your own picture instead, pass `imageUrl` (put the file in `public/`,
 * e.g. `<Hero imageUrl="/hero.jpg" …/>`). Only use art you have the rights to —
 * official PUBG key art is Krafton's and is not licensed for this.
 */

type ParachuteProps = { x: number; y: number; scale: number; opacity: number };

function Parachute({ x, y, scale, opacity }: ParachuteProps) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity}>
      <path d="M-11 0a11 8.5 0 0 1 22 0z" fill="currentColor" />
      <path
        d="M-10.5 0.5 -2 11 M10.5 0.5 2 11 M-3.8 1 -2 11 M3.8 1 2 11"
        stroke="currentColor"
        strokeWidth="0.9"
        fill="none"
      />
      <rect x="-2.3" y="10.8" width="4.6" height="6" rx="2.1" fill="currentColor" />
    </g>
  );
}

// Hand-placed so the drop looks scattered rather than gridded.
const PARACHUTES: ParachuteProps[] = [
  { x: 210, y: 96, scale: 1.5, opacity: 0.5 },
  { x: 365, y: 160, scale: 1.05, opacity: 0.38 },
  { x: 592, y: 74, scale: 0.8, opacity: 0.3 },
  { x: 1038, y: 120, scale: 1.25, opacity: 0.45 },
  { x: 1232, y: 70, scale: 0.9, opacity: 0.32 },
  { x: 1346, y: 182, scale: 1.6, opacity: 0.52 },
  { x: 1468, y: 112, scale: 1.0, opacity: 0.34 },
];

function HeroArt() {
  // Scoped so two heroes on one page cannot clash over gradient ids.
  const uid = useId().replace(/:/g, "");
  const id = (name: string) => `${name}-${uid}`;

  return (
    <svg
      viewBox="0 0 1600 600"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={styles.art}
    >
      <defs>
        {/* Overcast blue hour, not a sunset — keeps the steel-blue accent, not amber. */}
        <linearGradient id={id("sky")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#070a10" />
          <stop offset="42%" stopColor="#121824" />
          <stop offset="70%" stopColor="#1d2733" />
          <stop offset="88%" stopColor="#273646" />
          <stop offset="100%" stopColor="#32475c" />
        </linearGradient>

        <radialGradient id={id("glow")} cx="50%" cy="97%" r="62%">
          <stop offset="0%" stopColor="#7fa8c9" stopOpacity="0.5" />
          <stop offset="48%" stopColor="#4a7294" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={id("fade")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--background)" stopOpacity="0" />
          <stop offset="100%" stopColor="var(--background)" stopOpacity="1" />
        </linearGradient>

        <filter id={id("soft")} x="-20%" y="-40%" width="140%" height="180%">
          <feGaussianBlur stdDeviation="26" />
        </filter>

        <filter id={id("grain")}>
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </defs>

      <rect width="1600" height="600" fill={`url(#${id("sky")})`} />
      <rect width="1600" height="600" fill={`url(#${id("glow")})`} />

      {/* Cloud bank, blurred so it reads as haze rather than shapes. */}
      <g filter={`url(#${id("soft")})`} opacity="0.5">
        <ellipse cx="330" cy="190" rx="300" ry="58" fill="#0a0c12" />
        <ellipse cx="820" cy="140" rx="260" ry="44" fill="#0a0c12" />
        <ellipse cx="1300" cy="205" rx="320" ry="62" fill="#0a0c12" />
        <ellipse cx="640" cy="282" rx="420" ry="50" fill="#171b26" />
      </g>

      <g style={{ color: "#0b0e14" }}>
        {PARACHUTES.map((p) => (
          <Parachute key={`${p.x}-${p.y}`} {...p} />
        ))}
      </g>

      {/* Three ridgelines, each darker and lower, for depth. */}
      <path
        d="M0 432 120 406 262 421 382 393 520 413 660 386 820 405 980 380 1140 401 1300 378 1452 397 1600 385 1600 600 0 600Z"
        fill="#272d3c"
        opacity="0.85"
      />
      <path
        d="M0 472 140 451 300 467 460 441 620 461 780 437 940 457 1100 433 1262 453 1420 431 1600 449 1600 600 0 600Z"
        fill="#181d28"
      />
      <path
        d="M0 523 160 501 340 518 520 495 700 514 880 491 1060 510 1240 487 1420 506 1600 489 1600 600 0 600Z"
        fill="#0d1017"
      />

      {/* Haze kicked up along the horizon. */}
      <ellipse
        cx="800"
        cy="516"
        rx="760"
        ry="46"
        fill="#4a5a6e"
        opacity="0.18"
        filter={`url(#${id("soft")})`}
      />

      <rect
        width="1600"
        height="600"
        filter={`url(#${id("grain")})`}
        opacity="0.055"
        style={{ mixBlendMode: "overlay" }}
      />

      {/* Melt into the page background so there is no hard seam. */}
      <rect y="400" width="1600" height="200" fill={`url(#${id("fade")})`} />
    </svg>
  );
}

export function Hero({
  eyebrow,
  title,
  subtitle,
  action,
  imageUrl,
  size = "default",
  fullBleed = false,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  /** Optional artwork from `public/`. Must be art you have the rights to use. */
  imageUrl?: string;
  size?: "default" | "compact";
  /** Stretch edge to edge, escaping the centred page container. */
  fullBleed?: boolean;
}) {
  // If the file is not there, quietly fall back to the drawn scene rather than
  // showing a broken image.
  const [imageBroken, setImageBroken] = useState(false);
  const showImage = Boolean(imageUrl) && !imageBroken;

  return (
    <section
      className={cn(styles.hero, fullBleed && "full-bleed")}
      data-size={size}
      data-full-bleed={fullBleed}
    >
      {showImage ? (
        <img
          src={imageUrl}
          alt=""
          onError={() => setImageBroken(true)}
          className={styles.image}
        />
      ) : (
        <HeroArt />
      )}

      {/* Readability scrim: the text must survive whatever art sits behind it.
          A photograph needs a heavier one than the drawn scene. */}
      <div className={styles.scrim} data-image={showImage} />
      {showImage ? <div className={styles.scrimTop} /> : null}

      <div className={styles.body} data-size={size}>
        {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}

        <h1 className={styles.title} data-size={size}>
          {title}
        </h1>

        {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}

        {action ? <div className={styles.action}>{action}</div> : null}
      </div>
    </section>
  );
}
