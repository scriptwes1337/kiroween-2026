# v4 plan: private friend duel on a LAN and on a VPS with Coolify (read-only audit, nothing implemented)

Author: Kiro CLI. Read: `midnight-shelter-kiro/server/index.ts`, `server/duels.ts`, `src/shared/protocol.ts`, `package.json`, `README.md`, `.gitignore`, the transport URL in `src/screens/DuelSlot.tsx`. The app folder has no Dockerfile, `.dockerignore`, compose file or deploy doc. `docker --version` reports 29.10.0 (client); `docker info` cannot reach a daemon (`/var/run/docker.sock` missing), so **no image can be built or run on this machine right now**. Nothing was built, run, deployed or pushed. The Coolify notes below come from the three official pages root named; I did not re-read them.

## 1. What the server does today

- `server/index.ts` serves `dist/` and attaches the duel WebSocket at `/ws` on the **same port** (`PORT`, default 4182). It **always listens on `127.0.0.1`** (hard-coded), so other machines and a container's published port cannot reach it. This is the one hard blocker.
- `MS_ALLOWED_HOSTS=a,b` adds bare host names to the default loopback list (`localhost`, `127.0.0.1`, `[::1]`). Every upgrade needs a listed `Host`, and a browser `Origin` must equal `Host` (scheme http/https) or be an exact `allowedOrigins` entry (not exposed as env). This blocks DNS rebinding and works unchanged behind an HTTPS reverse proxy that keeps the `Host` header (Origin `https://duel.example` and Host `duel.example` match).
- The client builds the socket URL from the page (`wss:` on https, `ws:` on http, same host, `/ws`), so no client config is needed.
- Rooms, matches and typed text live **only in memory in one process**: 6-character codes from a 31-letter alphabet (`crypto.randomInt`), 2 players, 50 rooms and 120 clients max, 10 minute idle expiry, 2 hour room lifetime. A restart or redeploy **ends every match**, and two instances would split rooms. One instance only; no sticky sessions can fix a split because a code exists in only one process.
- Per-address limits use the **socket address only** (IPv6 /64); `X-Forwarded-For` is never read. SIGINT/SIGTERM close all sockets and rooms.

## 2. Gaps and risks

| # | Gap | Effect | Severity |
|---|---|---|---|
| G1 | Bind address fixed to `127.0.0.1` | LAN and container use impossible | blocker |
| G2 | Behind Coolify's Traefik every player has the proxy's address | The per-address caps (16 connections, 8 rooms, 100 frames/s shared, **20 failed joins a minute then a one-minute join block**) apply to all players together: 8 concurrent duels at most, and one person guessing codes blocks joins for everyone | high for VPS |
| G3 | No health endpoint | Healthcheck must fetch `/` (whole `index.html`); fine but noisy | low |
| G4 | Static handler reads each whole file into memory per request, ignores method, has no `Range` support and no security headers | Large MP4s (`dist/` is 37 MB) are buffered per request (memory pressure on a small VPS under parallel loads); no seeking; no `X-Content-Type-Options`, CSP or `frame-ancestors` | medium for VPS |
| G5 | Room codes are invitations, not authentication | Anyone who has the URL and a live code can take the guest slot; codes are hard to guess (887 million, rate limited) but are shared in chat | by design; document |
| G6 | LAN is plain HTTP | Keystroke intents and names cross the LAN unencrypted | accepted for a home LAN; document |
| G7 | Single in-memory instance | Redeploy, restart or a Coolify rolling update (old and new container briefly both live) ends or splits matches | by design; document, deploy when idle |
| G8 | `start` script relies on the default port; `npm ci` in a build image installs `playwright` (dev) | Bigger build; possible browser download in CI | low |

## 3. Minimal implementation (next phase; small, testable)

1. `server/index.ts`:
   - `HOST` env (default `127.0.0.1`; container sets `0.0.0.0`), used in `listen` and the log line.
   - `MS_PUBLIC_ORIGIN` (optional, for example `https://duel.example.com`): parse with `new URL`, require http/https and no path; add its hostname to the allowed hosts and its exact origin to `allowedOrigins`. Keep `MS_ALLOWED_HOSTS` for extra names (LAN IP, `name.local`).
   - `MS_TRUSTED_PROXIES` (optional, exact IP list, empty by default): only when the socket address is in that list, take the **right-most** `X-Forwarded-For` entry as the client address for per-address limits; otherwise use the socket address. Never trust the header from anyone else. Alternative for the first VPS version: `MS_PER_IP=off`, which keeps the global caps (50 rooms, 120 clients, per-connection 30 frames/s, 6 wrong codes per connection) and drops only the shared-address ones. `duels.ts` needs one small option to accept a client-address function; the rest is env parsing.
   - `GET /healthz` returning `200 ok` (no room count, nothing private). Only `GET` and `HEAD` for static files (405 otherwise); stream files (`createReadStream`) with a simple single-range `Range` reply for media; add `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and a CSP of `default-src 'self'; connect-src 'self'; img-src 'self' data:; media-src 'self'; frame-ancestors 'none'` (check the app runs with it before adding; inline styles from React `style=` need `style-src 'self' 'unsafe-inline'`).
2. Tests (Node, ephemeral port, like `tests/server.test.ts`): HOST respected; `MS_PUBLIC_ORIGIN` host and origin accepted, a different Host or Origin refused; with `MS_TRUSTED_PROXIES` a spoofed `X-Forwarded-For` from an untrusted socket is ignored and a trusted one is used; `/healthz` 200; non-GET 405; `Range` 206.
3. Later smoke (allowed next phase): a local reverse proxy (for example Caddy or Traefik in Docker) terminating TLS for a test name, with two browsers joining a room over `wss://`.

## 4. Container files to add (proposal)

`midnight-shelter-kiro/Dockerfile`:
```dockerfile
# build: needs dev dependencies for tsc and vite
FROM node:22-alpine AS build
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm run verify:media

# runtime: Node 22.18+ runs the .ts server directly (--experimental-strip-types)
FROM node:22-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4182
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server ./server
COPY src ./src
COPY content ./content
USER node
EXPOSE 4182
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4182/healthz >/dev/null || exit 1
CMD ["node", "--experimental-strip-types", "server/index.ts"]
```
Notes: the server imports `src/shared/**` and `src/content/index.ts`, which reads `content/`; `src` is copied whole for simplicity (only `src/shared` and `src/content` are needed). Pin the base image to a digest or a `22.x` minor once chosen. `verify:media` in the build stage checks the 101 media files against the manifest; drop it if the manifest path is outside the build context (it lives in `../evidence/...`, so with base directory `midnight-shelter-kiro` it is **not** available: either copy the manifest into the app folder later or skip that step in the image).

`midnight-shelter-kiro/.dockerignore`:
```
node_modules
dist
qa/results
qa/shots
*.log
.DS_Store
```
(`tests/`, `qa/` and `tools/` may also be excluded from the image; the build stage only needs `src`, `content`, `public`, `index.html`, configs and `scripts/`.)

Optional `compose.yaml` for local runs only:
```yaml
services:
  duel:
    build: .
    ports: ["4192:4182"]     # host 4192, so root's 4182 QA server is untouched
    environment:
      MS_ALLOWED_HOSTS: "192.168.1.20,my-mac.local"   # the names friends type
    restart: unless-stopped
```

## 5. LAN setup (after G1 is fixed; separate port 4192)

```sh
cd midnight-shelter-kiro
npm ci && npm run build
ipconfig getifaddr en0                     # macOS Wi-Fi address, for example 192.168.1.20
HOST=0.0.0.0 PORT=4192 MS_ALLOWED_HOSTS=192.168.1.20,$(scutil --get LocalHostName).local npm start
```
- Friends on the same network open `http://192.168.1.20:4192/` (or `http://<LocalHostName>.local:4192/`), choose **Private duel**, one creates a room, the other enters the code.
- macOS will ask to allow incoming connections for `node`; allow it for the duration only. Stop with Ctrl+C.
- Any other name (a different IP, a router DNS name) must be added to `MS_ALLOWED_HOSTS`, or the socket is refused with 403 (the page loads, the duel cannot connect).
- Plain HTTP on the LAN (G6). Do not port-forward this to the Internet; use the VPS plan for that.
- Until G1 is implemented the only working setup is two windows on the same computer.

## 6. Coolify plan (VPS)

- **Application, build pack Dockerfile.** Base directory `/midnight-shelter-kiro`; Dockerfile location `/Dockerfile` (relative to the base directory). The app must listen on `0.0.0.0` (the image sets `HOST=0.0.0.0`). Ports exposes `4182`.
- **Domain**: `https://duel.example.com` (an https domain in Coolify; there is no separate `wss://` entry). Traefik handles TLS and forwards the WebSocket upgrade on the same host and port; the client uses `wss://duel.example.com/ws` automatically.
- **Environment**: `MS_PUBLIC_ORIGIN=https://duel.example.com` (after step 3.1), or today `MS_ALLOWED_HOSTS=duel.example.com`; `MS_PER_IP=off` or `MS_TRUSTED_PROXIES=<Traefik address>` (G2). No secrets are needed.
- **Healthcheck**: the image `HEALTHCHECK`, or Coolify's own on path `/healthz`, port 4182.
- **Instances**: exactly one. Expect every match to end on redeploy or restart; deploy when nobody is playing. If Coolify uses a rolling update, old and new containers can both serve for a moment; a room created in one is unknown to the other (G7).
- **Whole-app access (optional, separate from room codes)**: Coolify can put HTTP basic auth on a resource via Traefik middleware for a normal application (root's reading: the UI option is not available for Compose resources). Basic auth protects the page and, in browsers that resend the credentials on the same-origin upgrade, the socket; verify in the later smoke before relying on it. Room codes remain invitations, not authentication (G5).
- No account settings, secrets or repository settings are part of this plan, and nothing has been deployed or published.

## 7. Order of work (next phase)

1. G1 `HOST` and G2 proxy handling, with the Node tests in section 3.
2. `/healthz`, method check, streaming with `Range`, headers (G3, G4), tests.
3. Dockerfile, `.dockerignore`, optional compose; local `docker build` and run on port 4192 once a Docker daemon is available here.
4. Local TLS reverse-proxy smoke with two browsers over `wss://`.
5. README section "Play with a friend" (LAN steps, VPS notes, limits: one instance, restarts end matches, codes are not authentication, LAN is plain HTTP).
