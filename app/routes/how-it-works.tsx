import {
  CalendarDays,
  Crown,
  ListOrdered,
  Medal,
  Shuffle,
  Swords,
  UserPlus,
  Vote,
} from "lucide-react";
import { Link } from "react-router";

import { PageTitle, PrimaryPanel } from "~/components/app-ui";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import {
  DEFAULT_FINALS_PLACEMENT,
  DEFAULT_KILL_POINTS,
  DEFAULT_SOLO_PLACEMENT,
  SMALL_LOBBY_MAPS,
} from "~/lib/tournament";
import { getUser } from "~/lib/session.server";
import styles from "./how-it-works.module.scss";

import type { Route } from "./+types/how-it-works";

export function meta() {
  return [
    { title: "Jak turnaj probíhá · PUBG LAN" },
    {
      name: "description",
      content:
        "Soukromá lobby, hlasování o mapě a módu a jedna celková tabulka od prvního kola až po sólo finále.",
    },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getUser(request);
  return {
    loggedIn: Boolean(user),
    onboarded: Boolean(user?.onboardedAt),
  };
}

function Chip({
  children,
  tone = "default",
}: {
  children: React.ReactNode;
  tone?: "default" | "accent" | "muted" | "dashed";
}) {
  return (
    <span className={styles.chip} data-tone={tone}>
      {children}
    </span>
  );
}

type Step = {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  text: React.ReactNode;
  visual?: React.ReactNode;
};

function FlowSteps({ steps }: { steps: Step[] }) {
  return (
    <ol className={styles.flowList}>
      {steps.map((step) => (
        <li key={step.label} className={styles.flowStep}>
          <span className={styles.flowMarkerWrap}>
            <span className={styles.flowMarker}>
              <step.icon size={20} />
            </span>
          </span>
          <div className={styles.flowBody}>
            <h3 className={styles.flowLabel}>{step.label}</h3>
            <p className={styles.flowText}>{step.text}</p>
            {step.visual ? <div className={styles.flowVisual}>{step.visual}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function HowItWorks({ loaderData }: Route.ComponentProps) {
  const { loggedIn, onboarded } = loaderData;

  const steps: Step[] = [
    {
      icon: UserPlus,
      label: "Lobby",
      text: "Zaregistruješ se jménem z PUBG a přidáš se do lobby. Admin ji uzavře, až budou uvnitř všichni, kdo ten večer hrají.",
      visual: (
        <>
          <Chip>Cpt_Chicken</Chip>
          <Chip>Lovely_Panda</Chip>
          <Chip tone="dashed">+ ty</Chip>
        </>
      ),
    },
    {
      icon: ListOrdered,
      label: "Hodnocení hráčů",
      text: "Ohodnotíš ostatní od nejlepšího po nejhoršího. Z hodnocení celé lobby vznikne skóre, podle kterého se v každém kole míchají vyrovnané týmy.",
      visual: (
        <>
          <Chip tone="muted">anonymně</Chip>
          <Chip tone="muted">1 × za turnaj</Chip>
        </>
      ),
    },
    {
      icon: Vote,
      label: "Hlasování o kole",
      text: "Před každým kolem lobby hlasuje: jaká mapa a jaký mód — sólo, duo nebo trio. Nejvíc hlasů vyhrává, remízu rozhodne los.",
      visual: (
        <>
          <Chip tone="accent">Karakin</Chip>
          <Chip>Sanhok</Chip>
          <Chip>Paramo</Chip>
          <Chip tone="dashed">Duo</Chip>
          <Chip tone="dashed">Trio</Chip>
          <Chip tone="dashed">Sólo</Chip>
        </>
      ),
    },
    {
      icon: Shuffle,
      label: "Základní část",
      text: "Odehraješ víc kol v namíchaných týmech podle aktuálního skóre (v sólo kole hraješ sám za sebe). Body za umístění i za zabití sbíráš sám za sebe a padají do jedné celkové tabulky — bez ohledu na to, s kým jsi zrovna hrál.",
      visual: (
        <>
          <Chip tone="accent">1. místo {DEFAULT_SOLO_PLACEMENT[0]} b.</Chip>
          <Chip>2. místo {DEFAULT_SOLO_PLACEMENT[1]} b.</Chip>
          <Chip tone="muted">+{DEFAULT_KILL_POINTS} b. za zabití</Chip>
        </>
      ),
    },
    {
      icon: Swords,
      label: "Soukromá lobby, malá zóna",
      text: "Hraje se v soukromé lobby pro ~12 hráčů, ne ve veřejné stovce. Proto se hlasuje jen z map stavěných na menší počet hráčů — zóna se stáhne rychle a souboje začnou hned, místo dlouhého přejíždění po mapě pro 100 lidí.",
      visual: SMALL_LOBBY_MAPS.map((map) => <Chip key={map}>{map}</Chip>),
    },
    {
      icon: Crown,
      label: "Finálové kolo: sólo",
      text: "Poslední kolo turnaje je vždycky sólo — každý sám za sebe, bez týmů. Umístění a zabití se počítají stejně jako v ostatních kolech a připočtou se do stejné celkové tabulky.",
      visual: (
        <>
          <Chip tone="accent">Finále = sólo</Chip>
          <Chip tone="muted">stejná tabulka</Chip>
        </>
      ),
    },
    {
      icon: Medal,
      label: "Vyhlášení",
      text: "Vyhrává hráč s nejvíc body ze všech kol dohromady — ne jen z finálového kola. To finále ale většinou rozhodne, protože nejtěsnější souboje o špici tabulky se sejdou právě tam.",
      visual: <Chip tone="accent">Celkový šampion</Chip>,
    },
  ];

  const cta = !loggedIn ? (
    <Button asChild size="lg" className={styles.ctaButton}>
      <Link to="/login">Zaregistrovat se</Link>
    </Button>
  ) : !onboarded ? (
    <Button asChild size="lg" className={styles.ctaButton}>
      <Link to="/onboarding">Dokončit registraci</Link>
    </Button>
  ) : (
    <Button asChild size="lg" className={styles.ctaButton}>
      <Link to="/">Zobrazit turnaje</Link>
    </Button>
  );

  return (
    <div className={styles.stack}>
      <PageTitle
        title="Jak turnaj probíhá"
        description="Soukromé lobby, hlasování o mapě a módu, a jedna celková tabulka od prvního kola až po sólo finále."
      />

      <PrimaryPanel
        tone="accent"
        title="Jedna tabulka, od lobby až po finále"
        description="Ať hraješ duo, trio nebo sólo kolo, body sbíráš sám za sebe do jediného celkového pořadí. Poslední kolo je vždycky sólo — a i to se počítá do stejné tabulky."
      />

      <Card>
        <CardContent>
          <FlowSteps steps={steps} />
        </CardContent>
      </Card>

      <PrimaryPanel
        title="Finálové bodování"
        description={`Finálové sólo kolo se počítá úplně stejně jako ostatní kola a sčítá se do celkové tabulky — žádné samostatné "finálové body" navíc. (Výchozí křivka pro týmová finálová utkání: ${DEFAULT_FINALS_PLACEMENT.slice(0, 3).join(" · ")}… bodů za umístění, upravitelná adminem.)`}
      />

      <PrimaryPanel
        title={loggedIn ? "Připraven?" : "Chceš hrát?"}
        description={
          loggedIn
            ? "Mrkni na lobby svého turnaje."
            : "Zaregistruj se jménem z PUBG a přidej se do lobby."
        }
      >
        {cta}
      </PrimaryPanel>
    </div>
  );
}
