/**
 * Server-only configuration. Never import this from component code.
 *
 * Cloudflare Workers does not expose configuration on `process.env` at module
 * scope — it hands bindings to the fetch handler per request. `workers/app.ts`
 * therefore calls `setRuntimeEnv(env)` before any loader runs, and everything
 * here reads lazily through `opt()` so nothing is captured at import time.
 * `process.env` remains the fallback for Node contexts (scripts, tests).
 */

let runtimeEnv: Record<string, unknown> | null = null;

export function setRuntimeEnv(next: Record<string, unknown>): void {
  runtimeEnv = next;
}

function opt(name: string): string | undefined {
  const raw =
    runtimeEnv?.[name] ??
    (typeof process !== "undefined" ? process.env?.[name] : undefined);
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed ? trimmed : undefined;
}

const isProduction = import.meta.env.PROD;

export const env = {
  get isProduction() {
    return isProduction;
  },
  get supabaseUrl() {
    return opt("SUPABASE_URL");
  },
  get supabaseServiceRoleKey() {
    return opt("SUPABASE_SERVICE_ROLE_KEY");
  },
  get sessionSecret() {
    const secret = opt("SESSION_SECRET");
    if (secret) return secret;
    if (isProduction) {
      throw new Error(
        "SESSION_SECRET is not set. It signs the login cookie — set it with `wrangler secret put SESSION_SECRET`.",
      );
    }
    return "dev-only-insecure-session-secret";
  },
};

/**
 * Public origin of this deployment, used to build the device-pairing claim URL.
 * Derived from the request so a workers.dev or preview URL needs no config;
 * APP_URL overrides it when the app sits behind a custom domain or proxy.
 */
export function appOrigin(request: Request): string {
  const configured = opt("APP_URL");
  if (configured) return configured.replace(/\/+$/, "");
  return new URL(request.url).origin;
}

export const hasSupabase = (): boolean =>
  Boolean(env.supabaseUrl && env.supabaseServiceRoleKey);
