import { Form, Link, data } from "react-router";

import { PageTitle } from "~/components/app-ui";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { createUserSession, getUser, takeFlash } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";
import { cn } from "~/lib/utils";
import styles from "./auth.claim.module.scss";

import type { Route } from "./+types/auth.claim";

export function meta() {
  return [{ title: "Zadat kód zařízení · PUBG LAN" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const user = await getUser(request);
  const { error, headers } = await takeFlash(request);

  return data(
    {
      // Prefilled when the page was opened from a scanned QR code.
      code: (url.searchParams.get("code") ?? "").toUpperCase().slice(0, 6),
      signedInAs: user?.displayName ?? null,
      error,
    },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const code = String(form.get("code") ?? "")
    .trim()
    .toUpperCase();

  if (!/^[A-Z0-9]{6}$/.test(code)) {
    return data({ error: "Kód má 6 znaků — písmena a číslice." }, { status: 400 });
  }

  // Claiming is atomic in the store, so two devices cannot share one code.
  const user = await getStore().consumePairing(code);
  if (!user) {
    return data(
      { error: "Tento kód je neplatný, už byl použitý, nebo vypršel. Vygeneruj nový." },
      { status: 400 },
    );
  }

  return createUserSession(request, user.id, "/");
}

export default function AuthClaim({ loaderData, actionData }: Route.ComponentProps) {
  const { code, signedInAs, error } = loaderData;
  const message = actionData?.error ?? error;

  return (
    <div className={styles.page}>
      <PageTitle
        title="Zadat kód zařízení"
        description="Na zařízení, kde už jsi přihlášený, otevři menu a vyber „Přihlásit na jiném zařízení“."
      />

      {message ? (
        <Alert variant="destructive" className={styles.alert}>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ) : null}

      {signedInAs ? (
        <Alert className={styles.alert}>
          <AlertDescription>
            Toto zařízení je už přihlášené jako <strong>{signedInAs}</strong>. Kód ho
            přepne na druhý účet.
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Kód zařízení</CardTitle>
          <CardDescription>Šest znaků, na jedno použití.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form method="post" className={styles.form}>
            <div>
              <Label htmlFor="code">Kód</Label>
              <Input
                id="code"
                name="code"
                defaultValue={code}
                required
                maxLength={6}
                autoComplete="one-time-code"
                autoCapitalize="characters"
                autoFocus={!code}
                placeholder="K7P2Q9"
                className={cn("tabular", styles.codeInput)}
              />
            </div>
            <Button type="submit" size="lg" className={styles.fullButton}>
              Přihlásit se
            </Button>
          </Form>

          <p className={styles.hint}>
            Nemáš kód?{" "}
            <Link to="/login" className={styles.hintLink}>
              Zaregistruj se jménem
            </Link>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
