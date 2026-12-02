import { Form, data } from "react-router";

import { PageTitle, PlayerAvatar } from "~/components/app-ui";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { MAX_PUBG_NAME, sanitizeDisplayName } from "~/lib/format";
import { parseOnboarding } from "~/lib/onboarding.server";
import { requireOnboardedUser } from "~/lib/session.server";
import { RANKS } from "~/lib/skill";
import { getStore } from "~/lib/store/index.server";
import { UsernameTakenError } from "~/lib/store/types";
import styles from "./profile.module.scss";

import type { Route } from "./+types/profile";

export function meta() {
  return [{ title: "Profil · PUBG LAN" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireOnboardedUser(request);
  return { user };
}

export async function action({ request }: Route.ActionArgs) {
  const user = await requireOnboardedUser(request);
  const form = await request.formData();
  const intent = form.get("intent");
  const store = getStore();

  if (intent === "profile") {
    const parsed = parseOnboarding(form);
    if ("error" in parsed) return data({ error: parsed.error }, { status: 400 });

    await store.updateUser(user.id, parsed.patch);
    return { notice: "Profil uložen." };
  }

  if (intent === "rename") {
    const displayName = sanitizeDisplayName(String(form.get("displayName") ?? ""), "");
    if (displayName.length < 2) {
      return data({ error: "Zvol jméno dlouhé aspoň 2 znaky." }, { status: 400 });
    }
    try {
      await store.updateUser(user.id, { displayName });
    } catch (error) {
      if (error instanceof UsernameTakenError) {
        return data({ error: "Toto jméno už má někdo jiný." }, { status: 400 });
      }
      throw error;
    }
    return { notice: "Jméno upraveno." };
  }

  return data({ error: "Neznámá akce." }, { status: 400 });
}

export default function Profile({ loaderData, actionData }: Route.ComponentProps) {
  const { user } = loaderData;
  const error = actionData && "error" in actionData ? actionData.error : null;
  const notice = actionData && "notice" in actionData ? actionData.notice : null;

  return (
    <div className={styles.page}>
      <PageTitle title="Profil" description="Tvoje přezdívka a herní profil." />

      {error ? (
        <Alert variant="destructive" className={styles.alert}>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {notice ? (
        <Alert className={styles.alert}>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <div className={styles.stack}>
        <Card>
          <CardHeader>
            <CardTitle className={styles.identityTitle}>
              <PlayerAvatar name={user.displayName} src={user.avatarUrl} size="lg" />
              <span>
                {user.pubgName ?? user.displayName}
                {user.isAdmin ? <span className={styles.adminTag}>admin</span> : null}
              </span>
            </CardTitle>
            <CardDescription>Místní účet, přihlášený jménem.</CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Herní profil</CardTitle>
            <CardDescription>Přezdívka, pod kterou tě ostatní vidí v lobby.</CardDescription>
          </CardHeader>
          <CardContent>
            <Form method="post" className={styles.form}>
              <input type="hidden" name="intent" value="profile" />

              <div>
                <Label htmlFor="pubgName" className={styles.fieldLabel}>
                  Přezdívka v PUBG
                </Label>
                <Input
                  id="pubgName"
                  name="pubgName"
                  defaultValue={user.pubgName ?? user.displayName}
                  maxLength={MAX_PUBG_NAME}
                  required
                  autoComplete="off"
                  className={styles.fieldInput}
                />
                <p className={styles.fieldHint}>Přesně jak ji máš ve hře.</p>
              </div>

              <div>
                <Label className={styles.fieldLabel}>Jak na tom jsi se skillem?</Label>
                <p className={styles.fieldHint}>
                  Jenom výchozí odhad, dokud tě nestihnou ohodnotit ostatní v lobby.
                </p>
                <div
                  role="radiogroup"
                  aria-label="Jak na tom jsi se skillem?"
                  className={styles.scoreGrid}
                >
                  {RANKS.map((r) => (
                    <label key={r.value} className={styles.scoreOption} title={r.blurb}>
                      <input
                        type="radio"
                        name="selfRank"
                        value={r.value}
                        defaultChecked={user.selfRank === r.value}
                        required
                        className={styles.scoreInput}
                      />
                      <span className={styles.scoreValue}>{r.value}</span>
                      <span className={styles.scoreLabel}>{r.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <Button type="submit" size="lg">
                Uložit profil
              </Button>
            </Form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Zobrazované jméno</CardTitle>
            <CardDescription>
              Jméno, kterým ses zaregistroval. Ostatní tě v turnaji vidí pod
              přezdívkou z PUBG.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form method="post" className={styles.renameForm}>
              <input type="hidden" name="intent" value="rename" />
              <div className={styles.renameField}>
                <Label htmlFor="displayName" className={styles.srOnly}>
                  Zobrazované jméno
                </Label>
                <Input
                  id="displayName"
                  name="displayName"
                  defaultValue={user.displayName}
                  minLength={2}
                  maxLength={24}
                  required
                  className={styles.fieldInput}
                />
              </div>
              <Button type="submit" variant="secondary" size="lg">
                Uložit
              </Button>
            </Form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
