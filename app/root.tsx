import { Crosshair, LogOut, QrCode, Shield, User as UserIcon } from "lucide-react";
import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  NavLink,
  Outlet,
  Scripts,
  ScrollRestoration,
  useRouteLoaderData,
} from "react-router";

import { PlayerAvatar } from "~/components/app-ui";
import { LangToggle } from "~/components/lang-toggle";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Toaster } from "~/components/ui/sonner";
import { langFromCookieHeader, useT, type Lang } from "~/lib/i18n";
import { getUser } from "~/lib/session.server";
import { getStore } from "~/lib/store/index.server";

import styles from "./root.module.scss";

import type { Route } from "./+types/root";
import "./app.scss";

export function meta() {
  return [
    { title: "PUBG LAN Turnaj" },
    {
      name: "description",
      content:
        "Vedení PUBG LAN turnaje: lobby, vzájemné hodnocení hráčů a vyrovnané týmy.",
    },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getUser(request);
  return {
    user: user
      ? {
          id: user.id,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          isAdmin: user.isAdmin,
          onboarded: Boolean(user.onboardedAt),
        }
      : null,
    // Surfaced in the UI so seeded demo data is never mistaken for the real thing.
    usingDemoStore: getStore().kind === "memory",
    // Header toggle: Czech or Brno hantec (see ~/lib/i18n).
    lang: langFromCookieHeader(request.headers.get("Cookie")),
  };
}

export function Layout({ children }: { children: React.ReactNode }) {
  const root = useRouteLoaderData("root") as { lang?: Lang } | undefined;
  return (
    // Dark-only on purpose: this app lives on a projector and on phones in a dim room.
    // Hantec is still Czech, as far as browsers and screen readers care.
    <html lang="cs" data-lang={root?.lang ?? "cs"} className="dark">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

function NavItem({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <NavLink to={to} className={styles.navItem}>
      {children}
    </NavLink>
  );
}

export default function App({ loaderData }: Route.ComponentProps) {
  const { user, usingDemoStore } = loaderData;
  const t = useT();
  // During onboarding the nav would only be a way to escape the form.
  const showNav = user?.onboarded ?? false;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link to="/" className={styles.brand}>
            <Crosshair size={24} className={styles.brandIcon} />
            <span className={styles.brandText}>PUBG LAN CUP</span>
          </Link>

          <nav className={styles.nav}>
            {showNav ? <NavItem to="/">{t("Turnaje")}</NavItem> : null}
            <NavItem to="/how-it-works">{t("Jak to funguje")}</NavItem>
            {showNav && user?.isAdmin ? <NavItem to="/admin">Admin</NavItem> : null}
          </nav>

          <div className={styles.headerRight}>
            <LangToggle />
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className={styles.userTrigger}>
                    <PlayerAvatar name={user.displayName} src={user.avatarUrl} size="sm" />
                    <span className={styles.userName}>{user.displayName}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className={styles.menuWide}>
                  <DropdownMenuLabel className={styles.menuLabel}>
                    {user.displayName}
                    {user.isAdmin ? <span className={styles.adminTag}>admin</span> : null}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {showNav ? (
                    <>
                      <DropdownMenuItem asChild className={styles.mobileOnly}>
                        <Link to="/">{t("Turnaje")}</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild className={styles.mobileOnly}>
                        <Link to="/how-it-works">{t("Jak to funguje")}</Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to="/profile">
                          <UserIcon /> {t("Profil")}
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link to="/auth/pair">
                          <QrCode /> {t("Přihlásit na jiném zařízení")}
                        </Link>
                      </DropdownMenuItem>
                      {user.isAdmin ? (
                        <DropdownMenuItem asChild>
                          <Link to="/admin">
                            <Shield /> Admin
                          </Link>
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuSeparator />
                    </>
                  ) : null}
                  <DropdownMenuItem asChild>
                    <Link to="/logout">
                      <LogOut /> {t("Odhlásit se")}
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button asChild size="lg">
                <Link to="/login">{t("Přihlásit se")}</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      {usingDemoStore ? (
        <div className={styles.demoBanner}>
          <p className={styles.demoBannerText}>
            <strong>Ukázkový režim.</strong> Běží to na
            vygenerovaných datech v paměti — po restartu serveru zmizí. Přihlas se
            jako <code>Cpt_Chicken</code> (ukázkový admin). Pro skutečné ukládání
            nastav <code>SUPABASE_URL</code> a <code>SUPABASE_SERVICE_ROLE_KEY</code>.
          </p>
        </div>
      ) : null}

      <main className={styles.main}>
        <Outlet />
      </main>

      <footer className={styles.footer}>{t("Lobby → hodnocení → vyrovnané týmy → finále.")}</footer>

      {/* Fixed at the top centre, over the page — never shifts the layout. */}
      <Toaster position="top-center" />
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let title = "Něco se pokazilo";
  let detail = "Nastala neočekávaná chyba.";
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    title = error.status === 404 ? "Nenalezeno" : `Chyba ${error.status}`;
    detail =
      error.status === 404
        ? "Taková stránka neexistuje."
        : typeof error.data === "string"
          ? error.data
          : error.statusText || detail;
  } else if (import.meta.env.DEV && error instanceof Error) {
    detail = error.message;
    stack = error.stack;
  }

  return (
    <main className={styles.errorMain}>
      <Alert variant="destructive">
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>{detail}</AlertDescription>
      </Alert>
      {stack ? (
        <pre className={styles.errorStack}>
          <code>{stack}</code>
        </pre>
      ) : null}
      <Button asChild size="lg" variant="outline" className={styles.errorBack}>
        <Link to="/">Zpět na turnaje</Link>
      </Button>
    </main>
  );
}
