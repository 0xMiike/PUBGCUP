// Container entrypoint: serves the built worker with `wrangler dev`, passing the
// app's configuration from the container environment through as worker vars
// (the worker reads them from its `env`, not from process.env).
import { spawn } from "node:child_process";

const KEYS = [
  "SESSION_SECRET",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "PUBG_API_KEY",
  "PUBG_SHARD",
  "APP_URL",
];

const args = [
  "dev",
  "--config", "build/server/wrangler.json",
  "--ip", "0.0.0.0",
  "--port", process.env.PORT || "8787",
  "--enable-containers=false",
  "--show-interactive-dev-session=false",
];

for (const key of KEYS) {
  const value = process.env[key]?.trim();
  if (value) args.push("--var", `${key}:${value}`);
}

if (!process.env.SESSION_SECRET?.trim()) {
  console.error("SESSION_SECRET is not set; the production build will refuse logins without it.");
}

const child = spawn("wrangler", args, { stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
