import { ArrowRight } from "lucide-react";
import { Form, data, redirect } from "react-router";

import { PlayerAvatar } from "~/components/app-ui";
import { Alert, AlertDescription } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { MAX_PUBG_NAME } from "~/lib/format";
import { parseOnboarding } from "~/lib/onboarding.server";
import { requireUser, safeRedirect } from "~/lib/session.server";
import { RANKS } from "~/lib/skill";
import { getStore } from "~/lib/store/index.server";
import styles from "./onboarding.module.scss";

import type { Route } from "./+types/onboarding";

export function meta() {
  return [{ title: "Vítej · PUBG LAN" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireUser(request);
  const next = safeRedirect(new URL(request.url).searchParams.get("next"));

  // Already done — this form is shown once. Editing happens in the profile.
  if (user.onboardedAt) return redirect(next);

  return {
    next,
    // The username they registered with is the best first guess at their PUBG
    // nickname.
    suggestedName: user.pubgName ?? user.displayName,
    selfRank: user.selfRank,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const user = await requireUser(request);
  const form = await request.formData();
  const next = safeRedirect(String(form.get("next") ?? "/"));

  const parsed = parseOnboarding(form);
  if ("error" in parsed) return data({ error: parsed.error }, { status: 400 });

  await getStore().updateUser(user.id, {
    ...parsed.patch,
    onboardedAt: new Date().toISOString(),
  });

  return redirect(next);
}

export default function Onboarding({ loaderData, actionData }: Route.ComponentProps) {
  const { next, suggestedName, selfRank, displayName, avatarUrl } = loaderData;
  const error = actionData?.error ?? null;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <PlayerAvatar name={displayName} src={avatarUrl} size="lg" />
        <div>
          <h1 className={styles.heading}>Vítej, {displayName}</h1>
          <p className={styles.subheading}>
            Jedna rychlá otázka a jsi v lobby. Odpověď půjde kdykoli změnit v profilu.
          </p>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive" className={styles.errorAlert}>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Form method="post" className={styles.form}>
        <input type="hidden" name="next" value={next} />

        <section className={styles.section}>
          <Label htmlFor="pubgName" className={styles.sectionLabel}>
            Tvoje přezdívka v PUBG
          </Label>
          <p className={styles.sectionHint}>
            Přesně tak, jak ji máš ve hře — podle ní se později načítají statistiky.
            Záleží na velikosti písmen.
          </p>
          <Input
            id="pubgName"
            name="pubgName"
            defaultValue={suggestedName}
            placeholder="např. Cpt_Chicken"
            required
            maxLength={MAX_PUBG_NAME}
            autoComplete="off"
            className={styles.nameInput}
          />
        </section>

        <section className={styles.section}>
          <Label className={styles.sectionLabel}>Jak na tom jsi se skillem?</Label>
          <p className={styles.sectionHint}>
            Upřímná odpověď — ostatní tě navíc za chvíli ohodnotí v lobby, a čím míň
            se to bude lišit, tím líp se poskládají týmy.
          </p>
          <div role="radiogroup" aria-label="Jak na tom jsi se skillem?" className={styles.scoreGrid}>
            {RANKS.map((r) => (
              <label key={r.value} className={styles.scoreOption} title={r.blurb}>
                <input
                  type="radio"
                  name="selfRank"
                  value={r.value}
                  defaultChecked={selfRank === r.value}
                  required
                  className={styles.scoreInput}
                />
                <span className={styles.scoreValue}>{r.value}</span>
                <span className={styles.scoreLabel}>{r.label}</span>
              </label>
            ))}
          </div>
        </section>

        <Button type="submit" size="lg" className={styles.submit}>
          Hotovo, do lobby <ArrowRight />
        </Button>
      </Form>
    </div>
  );
}
