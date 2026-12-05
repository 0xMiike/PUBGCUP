# The app is a Cloudflare Worker, not a Node server, so the container builds it
# and serves the build with `wrangler dev` (the local workerd runtime).
# workerd needs glibc, hence Debian slim rather than Alpine.

FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production \
    WRANGLER_SEND_METRICS=false \
    PORT=8787
# Only wrangler is needed at runtime; install the exact version from the lockfile.
COPY package-lock.json ./
RUN npm install -g "wrangler@$(node -p "require('./package-lock.json').packages['node_modules/wrangler'].version")" \
    && npm cache clean --force \
    && rm package-lock.json
COPY --from=build /app/build ./build
COPY docker/start.mjs ./start.mjs
EXPOSE 8787
CMD ["node", "start.mjs"]
