# Module 13: deps -> builder -> runner. Only `runner` becomes the final image.
# No secret or placeholder is needed here: private pages and data are read at
# request time, so the build never opens a database connection.
FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Postinstall (prisma generate) needs files that are not copied yet.
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts --no-audit --no-fund

# Also used by the Compose `migrate` service, which needs the Prisma CLI.
FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=deps /app/node_modules ./node_modules
# Downloads the migration engine that --ignore-scripts skipped.
RUN npm rebuild @prisma/engines
COPY . .
RUN mkdir -p public && npx prisma generate \
    && PRIVATESESSION_CONTAINER_BUILD=1 npm run build

FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
# The server needs only `node`. The bundled package managers bring their own
# vulnerable packages and would help somebody who got into the container.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
    /usr/local/bin/corepack /usr/local/bin/yarn* /opt/yarn-*
COPY --from=builder /app/.next/standalone ./
# Not part of the standalone output; without them pages lose styles and assets.
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
# The image's built-in non-root `node` user; application files stay root-owned.
USER 1000:1000
EXPOSE 3000
CMD ["node", "server.js"]
