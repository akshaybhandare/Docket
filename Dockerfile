# syntax=docker/dockerfile:1

# -----------------------------------------------------------------------------
# Stage 1 — build the Docket frontend (React + Vite) into dist/
# -----------------------------------------------------------------------------
FROM node:22-alpine AS builder

WORKDIR /app

# Install dependencies first so this layer is cached between source changes.
COPY package.json package-lock.json ./
RUN npm ci

# PocketBase serves the built UI from pb_public/ on the same origin, so the
# PocketBase SDK talks to "/" at runtime. Override with --build-arg if the UI
# is ever served from a different host than the API.
ARG VITE_POCKETBASE_URL=/
ENV VITE_POCKETBASE_URL=${VITE_POCKETBASE_URL}

COPY . .
RUN npm run build

# -----------------------------------------------------------------------------
# Stage 2 — PocketBase serves the built UI + versions the schema at startup
# -----------------------------------------------------------------------------
FROM alpine:3.20

ARG POCKETBASE_VERSION=0.40.6
# BuildKit injects TARGETARCH for multi-platform builds; default to amd64 for
# plain `docker build`.
ARG TARGETARCH

LABEL maintainer="Docket"
LABEL description="Docket — self-hosted work board. PocketBase serving the built React UI."
LABEL org.opencontainers.image.source="https://github.com/akshaybhandare/Docket"
LABEL org.opencontainers.image.title="Docket"
LABEL org.opencontainers.image.description="Single-container work board: PocketBase API/dashboard + React frontend."

WORKDIR /app

# Fetch and unpack the pinned PocketBase release for the target architecture.
RUN apk add --no-cache wget unzip ca-certificates \
    && case "${TARGETARCH:-amd64}" in \
         amd64) PB_ARCH="amd64" ;; \
         arm64) PB_ARCH="arm64" ;; \
         *) echo "Unsupported TARGETARCH: ${TARGETARCH}" >&2; exit 1 ;; \
       esac \
    && wget -q -O /tmp/pocketbase.zip \
         "https://github.com/pocketbase/pocketbase/releases/download/v${POCKETBASE_VERSION}/pocketbase_${POCKETBASE_VERSION}_linux_${PB_ARCH}.zip" \
    && unzip -q /tmp/pocketbase.zip -d /app \
    && rm /tmp/pocketbase.zip \
    && chmod +x /app/pocketbase

# Schema migrations are applied automatically on `serve` (--automigrate default).
COPY pb_migrations/ /app/pb_migrations/

# Frontend built in stage 1 is served by PocketBase from pb_public/.
COPY --from=builder /app/dist/ /app/pb_public/

# Persistent PocketBase data (SQLite DB, uploads, settings).
RUN mkdir -p /pb_data
VOLUME ["/pb_data"]

EXPOSE 8090

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8090/api/health || exit 1

CMD ["/app/pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb_data", "--publicDir=/app/pb_public", "--migrationsDir=/app/pb_migrations"]
