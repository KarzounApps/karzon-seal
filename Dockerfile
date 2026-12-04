# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@11.25.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm run build

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8787

RUN addgroup -S karzon && adduser -S karzon -G karzon

COPY --from=builder --chown=karzon:karzon /app/dist ./dist
COPY --from=builder --chown=karzon:karzon /app/docker/server.mjs ./docker/server.mjs
COPY --from=builder --chown=karzon:karzon /app/package.json ./package.json

USER karzon

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8787/api/health || exit 1

CMD ["node", "docker/server.mjs"]
