import { Form, Link } from "react-router";

import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { logout } from "~/lib/session.server";
import styles from "./logout.module.scss";

import type { Route } from "./+types/logout";

export function meta() {
  return [{ title: "Odhlášení · PUBG LAN" }];
}

// Signing out is a mutation, so it happens on POST. The GET just asks.
export async function action({ request }: Route.ActionArgs) {
  return logout(request);
}

export default function Logout() {
  return (
    <div className={styles.page}>
      <Card>
        <CardHeader>
          <CardTitle>Odhlásit se?</CardTitle>
          <CardDescription>
            Ostatní přihlášená zařízení zůstanou přihlášená.
          </CardDescription>
        </CardHeader>
        <CardContent className={styles.actions}>
          <Form method="post">
            <Button type="submit">Odhlásit se</Button>
          </Form>
          <Button asChild variant="ghost">
            <Link to="/">Zůstat přihlášený</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
