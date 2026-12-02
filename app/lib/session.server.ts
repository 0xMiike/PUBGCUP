import { createCookieSessionStorage, redirect, type Session } from "react-router";

import { env } from "./env.server";
import { getStore } from "./store/index.server";
import type { AppUser } from "./store/types";

type SessionData = {
  userId: string;
};
type SessionFlashData = { error: string; notice: string };

export type AppSession = Session<SessionData, SessionFlashData>;

let storage: ReturnType<
  typeof createCookieSessionStorage<SessionData, SessionFlashData>
> | null = null;

// Built on first use, not at import time: `env.sessionSecret` is not readable at
// module scope on Workers (and throws in production when unset).
function getStorage() {
  return (storage ??= createCookieSessionStorage<SessionData, SessionFlashData>({
    cookie: {
      name: "__pubg_tourney",
      httpOnly: true,
      path: "/",
      // "lax", not "strict", so the cookie survives a QR scan opened via a
      // top-level navigation on another device.
      sameSite: "lax",
      secrets: [env.sessionSecret],
      secure: env.isProduction,
      maxAge: 60 * 60 * 24 * 30,
    },
  }));
}

export function getSession(request: Request): Promise<AppSession> {
  return getStorage().getSession(request.headers.get("Cookie"));
}

export function commitSession(session: AppSession): Promise<string> {
  return getStorage().commitSession(session);
}

export function destroySession(session: AppSession): Promise<string> {
  return getStorage().destroySession(session);
}

/** The signed-in user, or null. Never throws for anonymous visitors. */
export async function getUser(request: Request): Promise<AppUser | null> {
  const session = await getSession(request);
  const userId = session.get("userId");
  if (!userId) return null;

  // Cookie can outlive the row (e.g. the dev memory store restarted) — then the
  // visitor is simply signed out.
  return (await getStore().getUser(userId)) ?? null;
}

/**
 * A loader can run from a plain page visit or from the client router's
 * background `.data` single-fetch request (e.g. `/_.data` for the root route) —
 * `request.url` is the raw incoming URL either way. Building a bounce-back
 * `next` straight from that would send the user back to the internal `.data`
 * URL instead of the page they were actually on, so strip the suffix first.
 */
function pageUrlFor(request: Request): URL {
  const url = new URL(request.url);
  if (url.pathname.endsWith("/_.data")) {
    url.pathname = url.pathname.slice(0, -"_.data".length);
  } else if (url.pathname.endsWith(".data")) {
    url.pathname = url.pathname.slice(0, -".data".length);
  }
  return url;
}

export async function requireUser(request: Request): Promise<AppUser> {
  const user = await getUser(request);
  if (!user) {
    const url = pageUrlFor(request);
    throw redirect(`/login?next=${encodeURIComponent(`${url.pathname}${url.search}`)}`);
  }
  return user;
}

/**
 * A signed-in user who has finished onboarding. Everything downstream of login
 * needs their PUBG nickname and self-assessment, so anyone still missing them is
 * sent to the form first and bounced back here afterwards.
 */
export async function requireOnboardedUser(request: Request): Promise<AppUser> {
  const user = await requireUser(request);
  if (!user.onboardedAt) {
    const url = pageUrlFor(request);
    throw redirect(
      `/onboarding?next=${encodeURIComponent(`${url.pathname}${url.search}`)}`,
    );
  }
  return user;
}

export async function requireAdmin(request: Request): Promise<AppUser> {
  const user = await requireOnboardedUser(request);
  if (!user.isAdmin) {
    throw new Response("Jen pro adminy", { status: 403, statusText: "Forbidden" });
  }
  return user;
}

/**
 * Only ever redirect to our own paths, never to an attacker-supplied origin —
 * and never to React Router's internal single-fetch `.data` URL, which is
 * never a real page (see `pageUrlFor` above for how that can otherwise leak in).
 */
export function safeRedirect(target: string | null | undefined, fallback = "/"): string {
  if (!target || !target.startsWith("/") || target.startsWith("//")) return fallback;
  if (target.endsWith(".data") || target.includes(".data?")) return fallback;
  return target;
}

export async function createUserSession(
  request: Request,
  userId: string,
  redirectTo: string,
): Promise<Response> {
  const session = await getSession(request);
  session.set("userId", userId);
  return redirect(safeRedirect(redirectTo), {
    headers: { "Set-Cookie": await commitSession(session) },
  });
}

export async function logout(request: Request, redirectTo = "/login"): Promise<Response> {
  const session = await getSession(request);
  return redirect(redirectTo, {
    headers: { "Set-Cookie": await destroySession(session) },
  });
}

/** Read a one-shot flash message and the Set-Cookie that clears it. */
export async function takeFlash(
  request: Request,
): Promise<{ error?: string; notice?: string; headers: HeadersInit }> {
  const session = await getSession(request);
  const error = session.get("error");
  const notice = session.get("notice");
  return {
    error,
    notice,
    headers: { "Set-Cookie": await commitSession(session) },
  };
}

export async function redirectWithError(
  request: Request,
  to: string,
  message: string,
): Promise<Response> {
  const session = await getSession(request);
  session.flash("error", message);
  return redirect(to, { headers: { "Set-Cookie": await commitSession(session) } });
}
