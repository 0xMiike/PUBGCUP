import { createRequestHandler } from "react-router";

import { setRuntimeEnv } from "../app/lib/env.server";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request, env) {
    // Workers hands configuration in per request rather than via process.env, so
    // publish it before any loader or action runs. An isolate always receives the
    // same bindings, so this cannot leak between requests.
    setRuntimeEnv(env as unknown as Record<string, unknown>);
    return requestHandler(request);
  },
} satisfies ExportedHandler<Env>;
