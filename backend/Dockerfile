# syntax=docker/dockerfile:1.7
# Build from the repository root so the shared catalogues in assets/data are available:
#   docker build -f backend/Dockerfile -t ai-academy-api .
FROM node:20-bookworm-slim AS base
WORKDIR /app
ENV NODE_ENV=production

FROM base AS deps
COPY backend/package.json backend/package-lock.json* ./
RUN --mount=type=cache,target=/root/.npm npm ci --include=dev || npm install --include=dev

FROM deps AS build
COPY backend/tsconfig*.json ./
COPY backend/prisma ./prisma
COPY backend/src ./src
RUN npx prisma generate && npm run build && npm prune --omit=dev

FROM base AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends openssl tini && rm -rf /var/lib/apt/lists/* \
 && groupadd -r app && useradd -r -g app -u 10001 app
ENV DATA_DIR=/app/data
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/dist ./dist
COPY --from=build --chown=app:app /app/prisma ./prisma
COPY --chown=app:app backend/package.json ./
COPY --chown=app:app assets/data/curriculum.json assets/data/resources.json ./data/
USER app
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist/index.js"]
