# The Midnight Shelter (rebuild): one container serving dist/ and the private duel WebSocket on one port.
# Build context: this folder (midnight-shelter-kiro). Rooms live in memory in ONE process: run one instance only;
# a restart or redeploy ends every match. See DUELS.md.

# ---- build: dev dependencies for tsc and vite, then the production bundle in /app/dist
FROM node:22-alpine AS build
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 CI=1
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build
# The media manifests live outside this build context (../evidence), so the image cannot check them here.
# Instead it records the hashes of what it ships; DUELS.md shows how to compare them with the manifest.
RUN cd dist && find . -type f \( -name '*.webp' -o -name '*.png' -o -name '*.mp4' -o -name '*.m4a' -o -name '*.ttf' -o -name '*.woff2' \) \
      | sed 's#^\./##' | sort | xargs sha256sum > /app/media.sha256

# ---- runtime: Node 22 (>= 22.18 runs the .ts server with --experimental-strip-types), production dependencies only
FROM node:22-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4182
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/media.sha256 ./media.sha256
COPY server ./server
COPY src/shared ./src/shared
COPY src/content ./src/content
# server/duels.ts imports the fixed hero; hero.ts has only a type import (erased at runtime), so copy just this file.
COPY src/app/hero.ts ./src/app/hero.ts
COPY content ./content
USER node
EXPOSE 4182
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1
CMD ["node", "--experimental-strip-types", "server/index.ts"]
