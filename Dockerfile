# syntax=docker/dockerfile:1.7
ARG NODE_VERSION=22
ARG BUN_VERSION=1

FROM oven/bun:${BUN_VERSION}-alpine AS bun-bin

FROM node:${NODE_VERSION}-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=bun-bin /usr/local/bin/bun /usr/local/bin/bun

# Install exact dependencies declared by package.json and bun.lock.
# A missing or stale lockfile fails the image build rather than drifting versions.
FROM base AS dependencies
COPY package.json bun.lock ./
RUN --mount=type=cache,id=bun-cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

# Build the Next.js standalone bundle once per release SHA.
FROM dependencies AS builder
COPY . .
ARG DEPLOYMENT_VERSION=local
ENV NODE_ENV=production \
    DEPLOYMENT_VERSION=${DEPLOYMENT_VERSION} \
    NEXT_PUBLIC_DEPLOYMENT_VERSION=${DEPLOYMENT_VERSION}
RUN bun run build

# Shared unprivileged runtime base for runner and migrator images.
FROM node:${NODE_VERSION}-alpine AS runtime-base
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    HOME=/home/nextjs
RUN addgroup --system --gid 1001 nextjs \
 && adduser --system --uid 1001 --ingroup nextjs nextjs \
 && mkdir -p /home/nextjs/.cache \
 && chown -R nextjs:nextjs /home/nextjs /app

# Production Next.js standalone web server.
FROM runtime-base AS runner
COPY --from=builder --chown=nextjs:nextjs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nextjs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nextjs /app/public ./public
RUN mkdir -p .next/cache && chown -R nextjs:nextjs .next
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "server.js"]

# One-shot migration and system-admin bootstrap image built from the same SHA.
# Deploy runs migrations before replacing the running app container.
FROM runtime-base AS migrator
COPY --from=dependencies --chown=nextjs:nextjs /app/node_modules ./node_modules
COPY --chown=nextjs:nextjs package.json tsconfig.json ./
COPY --chown=nextjs:nextjs drizzle ./drizzle
COPY --chown=nextjs:nextjs scripts/migrate.ts scripts/bootstrap-system-admin.ts scripts/reconcile-payments.ts ./scripts/
COPY --chown=nextjs:nextjs src ./src
USER nextjs
CMD ["./node_modules/.bin/tsx", "scripts/migrate.ts"]
