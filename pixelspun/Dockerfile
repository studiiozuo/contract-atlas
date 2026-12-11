# PixelSpun web app (Next.js). The video service has its own image (video-service/Dockerfile).
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3100 MEDIA_ROOT=/media LOCAL_DATA_DIR=/data
RUN groupadd -g 10001 app && useradd -u 10001 -g app -m app && mkdir -p /media /data && chown app:app /media /data
COPY --from=build --chown=app:app /app/.next ./.next
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/package.json /app/next.config.ts ./
COPY --from=build --chown=app:app /app/agents ./agents
COPY --from=build --chown=app:app /app/scripts ./scripts
COPY --from=build --chown=app:app /app/supabase ./supabase
USER app
EXPOSE 3100
CMD ["npx", "next", "start", "-p", "3100"]
