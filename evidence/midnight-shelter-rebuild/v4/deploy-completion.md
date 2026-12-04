# v4 deployment readiness: server, container files, LAN and Coolify docs

Author: Kiro CLI (all code, tests, commands and this record). Plan: `../v4-duel-deploy-plan.md`. Nothing was deployed, pushed or published; no account, secret or Git setting was touched; the 4182 server was not restarted; no app build, Chrome run or full suite was run on the host.

## Files

| File | Change |
|---|---|
| `midnight-shelter-kiro/server/config.ts` (new) | Pure env parsing: `HOST`, `PORT`, `MS_ALLOWED_HOSTS`, `MS_PUBLIC_ORIGIN`, `MS_TRUSTED_PROXIES`, `MS_DIST`; `clientAddressFor(trusted)`; `ConfigError` for every invalid value |
| `server/http.ts` (new) | Static handler: GET/HEAD only (405 + `Allow`), `/healthz`, path confinement (no dotfiles, `..`, `\`, NUL, bad escapes; realpath inside the real root), streaming, single byte ranges (206/416), weak `ETag` and 304, cache rules (Vite hashed bundles one year immutable, everything else `no-cache`), security headers |
| `server/index.ts` | Uses both; `HOST` default `127.0.0.1`; warning for a non-loopback bind without duel hosts; request and header timeouts; graceful shutdown with a 3 s fallback |
| `server/duels.ts` | One new option `clientAddress?: (req) => string` for per-address limits (default unchanged: socket address) |
| `tests/deploy.test.ts` (new) | 16 tests (see below) |
| `Dockerfile`, `.dockerignore`, `compose.yml` (new) | Node 22 Alpine, two stages, non-root `node`, `HOST=0.0.0.0`, `PORT=4182`, `HEALTHCHECK` on `/healthz`, `/app/media.sha256`; compose publishes host 4193, read-only root, dropped capabilities |
| `DUELS.md` (new) | Configuration table, one computer, LAN (port 4193), container, Coolify steps, optional whole-app basic auth, invite codes are not authentication, limits |

No change to `src/`, engine, UI, audio, protocol, package files, README, spec, content or media.

## Environment contract (exact)

- `HOST`: IP literal or `localhost`; default `127.0.0.1`; the image sets `0.0.0.0`.
- `PORT`: 0-65535; default 4182.
- `MS_ALLOWED_HOSTS`: up to 32 bare host names (IPv4, bracketed or plain IPv6, DNS names); added to `localhost`, `127.0.0.1`, `[::1]`.
- `MS_PUBLIC_ORIGIN`: `http(s)://host[:port]` only; adds its host to the allowed hosts and its exact origin to `allowedOrigins`.
- `MS_TRUSTED_PROXIES`: up to 16 literal IPs; only for sockets from those addresses the right-most `X-Forwarded-For` entry that is a valid IP and not itself a listed proxy becomes the client address for per-address limits; malformed, missing or oversized (> 2048 characters) headers fall back to the socket address. The header is never read otherwise. Per-connection limits (30 frames/s, burst 40, 12 strikes, 6 wrong codes) and global caps (50 rooms, 120 clients) always apply.
- Invalid values: message `Midnight Shelter: configuration error: ...`, exit code 2.
- Duel socket policy unchanged: Host must be allowed; browser Origin must equal Host or be an exact allowed origin.

## Commands and actual results (raw output in `raw/`)

| Command | Result | Raw |
|---|---|---|
| `node --experimental-strip-types --test --test-timeout=120000 tests/deploy.test.ts tests/server-protocol.test.ts tests/server.test.ts` | **88 tests: 87 pass, 1 fail.** All 16 deploy tests and all 14 protocol tests pass. The failure is `server.test.ts` "assisted Soulfire" (line 822 expects the cut-in over after 1.3 s). Cause: `src/shared/engine/balance.ts` was changed by root at 22:21 to `cutinSeconds: 3.0` (v4 ultimate clip) after my run at about 22:20 passed 88/88; the test still assumes 1.2 s. Not caused by these server changes (the test fails the same way run alone, three times); root owns that test and the engine change. | `v4-server-tests.txt` |
| `npx tsc --noEmit` | exit 0 (whole tree at that moment) | `v4-typecheck.txt` |
| LAN smoke: `HOST=0.0.0.0 PORT=4193 MS_ALLOWED_HOSTS=192.168.0.166 node --experimental-strip-types server/index.ts`, then `node v4-smoke.mjs http://127.0.0.1:4193 http://192.168.0.166:4193` | 18/18 pass: `/healthz`, HEAD with CSP and nosniff, MP4 range 206 (1024 bytes), POST 405, encoded traversal refused, on both the loopback and the LAN address; two real WebSocket clients (host on loopback, guest on the LAN address) create a 6-character room, join, ready, countdown, snapshot with a 3-card hand, guest leaves, host gets `opponent-left`; foreign Origin 403, rebinding Host 403, client `X-Forwarded-For` ignored | `v4-smoke-lan-4193.txt`, `v4-smoke.mjs` |
| Public-origin smoke: `MS_PUBLIC_ORIGIN=https://duel.example.test MS_TRUSTED_PROXIES=127.0.0.1 PORT=4193 ...` | 4/4 pass after one harness fix: an upgrade with `Host: duel.example.test`, `Origin: https://duel.example.test` and forwarded headers (as Traefik passes them) opens; foreign Origin 403; unknown Host 403; CSP names `wss://duel.example.test`. First attempt failed the CSP check because Node `fetch` drops a custom Host header; the check now uses `http.request` (recorded in the file) | `v4-smoke-public-origin-4193.txt`, `v4-smoke-public-origin.mjs` |
| Config errors: `HOST=example.com`, `MS_PUBLIC_ORIGIN=https://duel.example.test/play`, `MS_TRUSTED_PROXIES=10.0.0.0/8` | each printed a configuration error and exited 2 | `v4-config-errors.txt` |
| Image file-set simulation without Docker: copied exactly the Dockerfile runtime set (`package*.json`, `server`, `src/shared`, `src/content`, `content`, `node_modules/ws`, `dist`) to a temporary folder and ran it on 127.0.0.1:4194, then the smoke | 13/13 pass, loopback only (proves the runtime copy list is complete for the server; it is not a container test) | `v4-smoke-image-layout-4194.txt`, `v4-image-layout-simulated.txt` |
| `docker --version`; `docker info`; `colima status`; Docker Desktop | client 29.10.0; **no daemon**; Docker Desktop not installed; Colima is installed but has only other projects' profiles, which I did not start | `v4-docker-availability.txt` |

Ports 4193 and 4194 were free before and after each run (checked with `lsof`); the temporary servers were stopped and `/tmp/ms-v4` removed.

**The served `dist/` was the existing build** (not rebuilt; the UI and media owners were still writing). The smokes say nothing about the latest UI.

## UNVERIFIED

- **`docker build` and the container itself (health, non-root at runtime, port mapping, read-only root):** not run, because no Docker daemon is available on this machine. The Dockerfile's `npm run build` also runs `tsc --noEmit` over the whole tree, so the image build fails if the tree does not typecheck at that moment.
- Media in the image: the build cannot read the manifests (they are outside the build context); the image records `/app/media.sha256` and `DUELS.md` gives the `sha256sum -c` command. Not run.
- Coolify, Traefik, TLS, basic auth over the WebSocket, a real reverse proxy, other browsers, phones, Internet latency.
- The CSP was not checked in Chrome against the current UI (inline `style=` is allowed; scripts must be same-origin files). Root's Chrome suite will show any blocked resource.

## Review

One read-only sub-agent (`general-task-execution`) reviewed `config.ts`, `http.ts`, `index.ts`, `Dockerfile`, `.dockerignore`, `compose.yml`. Fixed: a suffix range on an empty file produced `bytes 0--1/0` (now 416; test added). Not changed: a malformed or multi-range header returns 416 rather than RFC 9110's "ignore and send 200" (stricter, acceptable); `If-Modified-Since` and `If-None-Match: *` are not handled; the base image tag `node:22-alpine` is not pinned to a digest (the server needs Node 22.18+; pin when deploying).

## Known limits (documented in DUELS.md)

One instance, rooms in memory, a restart ends matches; room codes are invitations, not authentication; LAN is plain HTTP; without `MS_TRUSTED_PROXIES` all players behind a proxy share per-address limits (about 8 simultaneous duels, shared wrong-code block); the Coolify proxy's container IP can change when the proxy is recreated.

Owned source (server, Dockerfile, .dockerignore, compose.yml, deploy tests, DUELS.md) is **frozen**.
