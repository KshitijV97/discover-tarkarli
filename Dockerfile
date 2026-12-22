# The site as a container, for any host that runs one (Cloud Run in production, see docs/deployment.md).
# The same image also runs the migrations and the daily jobs.
FROM node:22-slim AS build
WORKDIR /app
ENV CI=1 NEXT_TELEMETRY_DISABLED=1 NEXT_OUTPUT=standalone
COPY package.json package-lock.json ./
COPY scripts/install-hooks.mjs scripts/
RUN npm ci
COPY . .
# Public values only: they end up in the browser. Secrets are given to the running container instead.
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_MEDIA_BASE_URL
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=8080
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build /app/node_modules/postgres ./node_modules/postgres
COPY db/migrations ./db/migrations
COPY scripts/migrate.mjs scripts/env.mjs scripts/run-daily.mjs ./scripts/
USER node
EXPOSE 8080
CMD ["node", "server.js"]
