import { hasSupabase } from "../env.server";
import { memoryStore } from "./memory.server";
import { supabaseStore } from "./supabase.server";
import type { Store } from "./types";

let resolved: Store | null = null;

/**
 * Supabase when it is configured, otherwise a seeded in-memory store so the app
 * is clickable before any backend exists.
 *
 * Resolved lazily and cached: configuration is not readable at module scope on
 * Cloudflare Workers (see `env.server.ts`).
 *
 * The memory store is a local-dev harness only — on Workers each isolate holds
 * its own copy, so writes appear to vanish at random. The UI says so when it is
 * in use.
 */
export function getStore(): Store {
  return (resolved ??= hasSupabase() ? supabaseStore : memoryStore);
}

export type { Store };
export * from "./types";
