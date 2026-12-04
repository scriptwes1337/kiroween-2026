# Private duels with a friend

A private duel is two people typing spells at each other through this app's own server. The server holds the whole match; the browsers send key presses only. This page covers three setups: two windows on one computer, a home network (LAN), and a server you rent (VPS) with Coolify.

## What to know first

- **A room code is an invitation, not a password.** Anyone who has the address and a live 6-character code can take the free seat. Codes are random (31^6, about 887 million) and wrong guesses are rate limited, but treat a shared code like a party invite. If you want only your friends to reach the app at all, add whole-app login in front (see "Optional whole-app login" below).
- **One server process, rooms in memory.** A restart or redeploy ends every match in progress. Run exactly one instance; two instances would each have their own rooms. Rooms close after 10 minutes without input and after 2 hours at most; the server holds at most 50 rooms and 120 connections.
- **No accounts, nothing saved.** The server uses fixed East/West Wayfarer names and one validated painted Ember appearance, and receives the duel's key presses; nothing is written to disk, and a match is gone when its room closes. No pronouns, bio, voice choice or settings appear in room frames. Opponents receive recent pace aggregates, not the other player's typed text or a key log.
- **The duel socket is same-origin.** The page connects to `/ws` on the same address it was loaded from (`ws://` on http, `wss://` on https). The server refuses a socket whose `Host` is not on its list or whose `Origin` does not match, which also blocks DNS-rebinding pages.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `HOST` | `127.0.0.1` | Address to listen on. `127.0.0.1` is this computer only; `0.0.0.0` is every network interface (LAN, containers). An IP address or `localhost`; anything else stops the server with exit code 2. |
| `PORT` | `4182` | Port for the page and the duel socket (one port for both). |
| `MS_ALLOWED_HOSTS` | (none) | Comma-separated **bare** host names that friends type in the address bar, for example `192.168.1.20,my-mac.local`. No scheme, port or path. Loopback names are always allowed. |
| `MS_PUBLIC_ORIGIN` | (none) | The exact public address behind an HTTPS proxy, for example `https://duel.example.com`. Adds that host name and that exact origin. Origin only: a path, query, fragment or user is an error. |
| `MS_TRUSTED_PROXIES` | (none) | Literal IP addresses of your own reverse proxy (up to 16, no ranges or names). Only for connections **from** those addresses does the server read `X-Forwarded-For` (the right-most entry that is not a listed proxy) to apply its per-player limits. From anyone else the header is ignored. |
| `MS_DIST` | `./dist` | Serve a different build folder. |

Startup prints the address and the allowed duel host names. A non-loopback `HOST` without `MS_ALLOWED_HOSTS` or `MS_PUBLIC_ORIGIN` prints a warning: the page would load for friends but their duel socket would be refused (403).

`GET /healthz` answers `200 ok` (nothing else, nothing private). Static files are served with `GET`/`HEAD` only, streamed, with single byte ranges for video and audio, `ETag` revalidation, a one-year cache for content-hashed bundles and security headers (CSP with `frame-ancestors 'none'`, `nosniff`, `no-referrer`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy`).

## 1. Two windows on one computer

```sh
npm ci
npm run build
npm start                      # http://127.0.0.1:4182/
```
Open two browser windows (two Chrome profiles work well), choose **Private duel**, **Create a room** in one, type the code in the other, both press **Ready**.

## 2. A friend on the same home network (LAN)

Use a separate port (here 4193) so a development server on 4182 keeps running.

```sh
npm ci
npm run build
ipconfig getifaddr en0                                    # macOS Wi-Fi address, for example 192.168.1.20
scutil --get LocalHostName                                # for example my-mac  ->  my-mac.local
HOST=0.0.0.0 PORT=4193 MS_ALLOWED_HOSTS=192.168.1.20,my-mac.local npm start
```
(On Linux use `hostname -I` for the address.)

Your friend, on the same Wi-Fi:
1. Opens `http://192.168.1.20:4193/` (or `http://my-mac.local:4193/`), exactly one of the names you listed.
2. Chooses **Private duel**, then **Join**, types your 6-character code, and presses **Ready** when you do.

Notes:
- macOS asks whether `node` may accept incoming connections; allow it while you play. Press Ctrl+C to stop.
- If the page loads but the duel says it cannot connect, the address your friend typed is not in `MS_ALLOWED_HOSTS`.
- A LAN connection is plain HTTP: names and key presses cross your network unencrypted. Do not forward this port to the Internet; use the VPS setup for that.

### In a container on your computer

With Docker running:
```sh
docker build -t midnight-shelter-kiro:local .
docker run --rm -p 4193:4182 -e MS_ALLOWED_HOSTS=192.168.1.20 --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges midnight-shelter-kiro:local
# or: MS_ALLOWED_HOSTS=192.168.1.20 docker compose up --build
```
The image runs as the unprivileged `node` user on Node 22, listens on `0.0.0.0:4182` inside the container and has a `HEALTHCHECK` on `/healthz`.

Check that the image ships the original media unchanged (the manifests live outside this folder, so the image build cannot check them itself):
```sh
docker run --rm -i midnight-shelter-kiro:local sh -c 'cd /app/dist && sha256sum -c -' < ../evidence/midnight-shelter-rebuild/media-manifest.sha256
```
The image also contains `/app/media.sha256`, a list of every media file it ships.

## 3. A server you rent, with Coolify

Coolify builds this folder's `Dockerfile` and puts its Traefik proxy (HTTPS) in front. Official references: [Dockerfile build pack](https://coolify.io/docs/applications/builds/dockerfile), [Domains](https://coolify.io/docs/core/networking/domains), [Traefik overview](https://coolify.io/docs/core/networking/proxy/traefik/overview).

1. **Source.** New resource from your Git repository. For a private repository use a deploy key (read-only) or a Git App. Never put secrets in the image; this app needs none.
2. **Build pack: Dockerfile.** **Base Directory** `/midnight-shelter-kiro` (the build context); **Dockerfile Location** `/Dockerfile` (relative to the base directory).
3. **Ports Exposes:** `4182`. The process must listen on `0.0.0.0`, which the image already sets (`HOST=0.0.0.0`).
4. **Domain:** add `https://duel.example.com` (protocol https). Coolify routes it to the first exposed port and gets the certificate. There is no separate `wss://` entry: the WebSocket uses the same https domain, so the page connects to `wss://duel.example.com/ws` on its own.
5. **Environment variables:** `MS_PUBLIC_ORIGIN=https://duel.example.com`. Optionally `MS_TRUSTED_PROXIES=<IP of the coolify-proxy container on the app's network>`, so each player gets their own per-player limits; find it on the server with `docker inspect coolify-proxy` and update it if the proxy is recreated. Without it every player shares the proxy's address, which caps the server at about 8 simultaneous duels and lets one person's wrong-code guesses briefly block joining for everyone.
6. **Health check:** path `/healthz`, port `4182` (the image's own `HEALTHCHECK` does the same).
7. **One instance.** Redeploy when nobody is playing: a redeploy ends all matches, and if old and new containers overlap for a moment each has its own rooms.
8. Deploy, then check the logs show `duel hosts: ... duel.example.com public origin: https://duel.example.com`, open the domain in two browsers and play a room.

### Optional whole-app login

Room codes do not authenticate anyone. To keep strangers away from the whole app, add HTTP basic authentication to the resource through Coolify's Traefik ([Traefik overview](https://coolify.io/docs/core/networking/proxy/traefik/overview), "Protect a resource"). Check in your browsers that the duel still connects after you log in (browsers resend the login on the same-origin WebSocket in most cases; this was not tested here).

## Limits (stated plainly)

- No reconnect: if a connection drops, that match ends with a result for the other player.
- Not tested here:
  - a real Coolify server, Traefik, TLS or basic auth;
  - the Docker image (no Docker daemon was available here);
  - two physical machines on a LAN;
  - Safari or Firefox, phones, Internet latency.
- What did run:
  - the local server checks in `../evidence/midnight-shelter-rebuild/v4/` (LAN binding and proxy-header unit and smoke checks on this one machine);
  - the two-browser Chrome duel suites (core, lockout, recast, phone), on one computer through 127.0.0.1. Those v5 results are historical. The current fresh two-context create/join/start/typing/sealed-ending check passed 11/11; see the [v7 duel fix handoff](../evidence/midnight-shelter-rebuild/v7/duel-fix-handoff.md). The final [v7 verification record](../evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md) includes all duel modes and the fresh two-context flow on candidate 2. Acceptance uses the complete run plus a focused practice-harness rerun; it is not a claim that all 33 suites passed in one uninterrupted aggregate.
- The container check above lists only the 101 original files. The full media set is 13 manifests and 301 files (`npm run verify:media` on `dist/`).
