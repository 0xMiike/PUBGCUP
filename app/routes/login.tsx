import { Form, Link, data, redirect } from "react-router";

import { Hero } from "~/components/hero";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Separator } from "~/components/ui/separator";
import { createUserSession, getUser, safeRedirect, takeFlash } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";
import { UsernameTakenError } from "~/lib/store/types";
import styles from "./login.module.scss";

import type { Route } from "./+types/login";

export function meta() {
  return [{ title: "Přihlášení · PUBG LAN" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  if (await getUser(request)) return redirect("/");

  const url = new URL(request.url);
  const { error, headers } = await takeFlash(request);

  return data(
    {
      next: safeRedirect(url.searchParams.get("next")),
      error,
    },
    { headers },
  );
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const username = String(form.get("username") ?? "").trim();
  const next = safeRedirect(String(form.get("next") ?? "/"));

  if (username.length < 2 || username.length > 24) {
    return data({ error: "Zvol jméno dlouhé 2 až 24 znaků." }, { status: 400 });
  }

  try {
    const user = await getStore().createUser({ displayName: username });
    return createUserSession(request, user.id, next);
  } catch (error) {
    if (error instanceof UsernameTakenError) {
      return data(
        {
          error:
            "Toto jméno je už zabrané. Pokud je to tvůj účet, přihlas se kódem nebo QR z druhého zařízení.",
        },
        { status: 400 },
      );
    }
    throw error;
  }
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const { next, error } = loaderData;
  const message = actionData?.error ?? error;

  return (
    <div className={styles.page}>
      <Hero
        size="compact"
        imageUrl="/hero.jpg"
        eyebrow="PUBG LAN"
        title="Přihlášení"
        subtitle="Zvol si přezdívku — jednou zabraná, patří tobě. Na druhém zařízení se přihlásíš kódem nebo QR."
      />

      {message ? (
        <Alert variant="destructive" className={styles.alert}>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Zaregistrovat se jménem</CardTitle>
          <CardDescription>
            Jméno musí být jedinečné. Jednou zabrané už nikdo jiný nemůže použít.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form method="post" className={styles.cardContent}>
            <input type="hidden" name="next" value={next} />
            <div>
              <Label htmlFor="username">Přezdívka</Label>
              <Input
                id="username"
                name="username"
                required
                minLength={2}
                maxLength={24}
                autoComplete="off"
                placeholder="Cpt_Chicken"
              />
            </div>
            <Button type="submit" size="lg" className={styles.fullButton}>
              Pokračovat
            </Button>
          </Form>
        </CardContent>
      </Card>

      <div className={styles.divider}>
        <Separator className={styles.dividerLine} />
        <span className={styles.dividerLabel}>nebo</span>
        <Separator className={styles.dividerLine} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Už jsi přihlášený jinde?</CardTitle>
          <CardDescription>
            Použij šestiznakový kód nebo QR ze svého druhého zařízení.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" className={styles.fullButton}>
            <Link to="/auth/claim">Zadat kód zařízení</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
