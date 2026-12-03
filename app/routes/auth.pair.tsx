import { RefreshCw, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { useRevalidator } from "react-router";

import { PageTitle } from "~/components/app-ui";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import { appOrigin } from "~/lib/env.server";
import { withCount } from "~/lib/format";
import { requireUser } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";
import { cn } from "~/lib/utils";
import styles from "./auth.pair.module.scss";

import type { Route } from "./+types/auth.pair";

export const PAIRING_TTL_MS = 10 * 60 * 1000;

export function meta() {
  return [{ title: "Přihlášení na jiném zařízení · PUBG LAN" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireUser(request);

  // A fresh single-use code per visit, so the page is useful the moment it opens.
  // This route has no actions, so nothing else can trigger an unexpected mint.
  const pairing = await getStore().createPairing(user.id, PAIRING_TTL_MS);

  return {
    code: pairing.code,
    expiresAt: pairing.expiresAt,
    claimUrl: `${appOrigin(request)}/auth/claim?code=${pairing.code}`,
    displayName: user.displayName,
  };
}

/**
 * Rendered in the browser only. The `qrcode` package reaches for `fs` in its Node
 * entry point, which the Workers bundle cannot take — importing it lazily from an
 * effect keeps it in a client chunk where the package's browser build is used.
 */
function QrImage({ value }: { value: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSrc(null);
    setFailed(false);

    import("qrcode")
      .then((mod) => {
        const toDataURL = mod.toDataURL ?? mod.default?.toDataURL;
        if (!toDataURL) throw new Error("qrcode has no toDataURL export");
        return toDataURL(value, {
          width: 440,
          margin: 1,
          errorCorrectionLevel: "M",
          color: { dark: "#09090b", light: "#ffffff" },
        });
      })
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [value]);

  if (failed) {
    return (
      <div className={styles.qrFallback}>
        QR kód se nepodařilo vykreslit. Opiš kód ručně.
      </div>
    );
  }

  if (!src) return <Skeleton className={styles.qrSkeleton} />;

  return <img src={src} alt={`QR kód s odkazem na ${value}`} className={styles.qrImage} />;
}

export default function AuthPair({ loaderData }: Route.ComponentProps) {
  const { code, claimUrl, expiresAt, displayName } = loaderData;
  const revalidator = useRevalidator();

  const [minutesLeft, setMinutesLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () =>
      setMinutesLeft(
        Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 60_000)),
      );
    tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, [expiresAt]);

  return (
    <div className={styles.page}>
      <PageTitle
        title="Přihlášení na jiném zařízení"
        description={`Naskenuj to telefonem, nebo kód opiš na přihlašovací stránce druhého zařízení. Přihlásí ho jako ${displayName}.`}
      />

      <Card>
        <CardHeader>
          <CardTitle className={styles.cardTitle}>
            <Smartphone size={16} className={styles.titleIcon} /> Jednorázový kód
          </CardTitle>
          <CardDescription>
            Na jedno použití.{" "}
            {minutesLeft === null
              ? "Platí 10 minut."
              : minutesLeft > 0
                ? `Vyprší asi za ${withCount(minutesLeft, "minutu", "minuty", "minut")}.`
                : "Tento kód už vypršel — vygeneruj nový."}
          </CardDescription>
        </CardHeader>
        <CardContent className={styles.cardContent}>
          <div className={styles.qrFrame}>
            <QrImage value={claimUrl} />
          </div>

          <div className={styles.codeBlock}>
            <div className={cn("tabular", styles.code)}>{code}</div>
            <p className={styles.claimUrl}>{claimUrl}</p>
          </div>

          <Button
            variant="outline"
            className={styles.fullButton}
            onClick={() => revalidator.revalidate()}
            disabled={revalidator.state !== "idle"}
          >
            <RefreshCw /> Nový kód
          </Button>

          <Alert>
            <AlertDescription>
              Kdokoli, kdo tento kód uvidí, se může přihlásit jako ty — dokud se
              nepoužije nebo nevyprší. Nedávej ho na stream.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </div>
  );
}
