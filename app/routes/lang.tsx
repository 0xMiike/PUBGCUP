import { data, redirect, type ActionFunctionArgs } from "react-router";

import { isLang, LANG_COOKIE } from "~/lib/i18n";

const ONE_YEAR = 60 * 60 * 24 * 365;

/** The header's language toggle posts here; the choice lives in a cookie. */
export async function action({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  const lang = form.get("lang");
  if (!isLang(lang)) return data({ error: "Unknown language" }, { status: 400 });

  const headers = {
    "Set-Cookie": `${LANG_COOKIE}=${lang}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax`,
  };
  // A plain (no-JS) form post goes back where it came from; a fetcher just
  // gets the cookie and lets the app revalidate in place.
  const back = form.get("redirectTo");
  if (typeof back === "string" && back.startsWith("/")) throw redirect(back, { headers });
  return data({ ok: true }, { headers });
}

export async function loader() {
  throw redirect("/");
}
