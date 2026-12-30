FROM node:20-bookworm-slim AS deps
WORKDIR /app/web
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-bookworm-slim AS builder
WORKDIR /app/web
ARG APP_VERSION=v1.0.0
ENV NEXT_TELEMETRY_DISABLED=1 \
    APP_VERSION=${APP_VERSION} \
    JWT_SECRET=build-time-only-placeholder-secret-2026
COPY --from=deps /app/web/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:20-bookworm-slim AS runner
WORKDIR /app/web
ARG APP_VERSION=v1.0.0
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    APP_VERSION=${APP_VERSION}

RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/database /app/web/storage/cvs /app/web/storage/media

COPY package.json package-lock.json ./
COPY --from=deps /app/web/node_modules ./node_modules
RUN npm prune --omit=dev && npm cache clean --force
COPY --from=builder /app/web/.next ./.next
COPY --from=builder /app/web/public ./public
COPY --from=builder /app/web/scripts ./scripts
COPY --from=builder /app/web/storage ./storage

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1

CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
