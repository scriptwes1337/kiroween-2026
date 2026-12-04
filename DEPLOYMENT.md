# Deployment handoff (one Node instance)

**No public destination has been supplied, and nothing has been deployed.** This page is for whoever hosts the game. Full details: [midnight-shelter-kiro/DUELS.md](midnight-shelter-kiro/DUELS.md). Container files: [Dockerfile](midnight-shelter-kiro/Dockerfile), [compose.yml](midnight-shelter-kiro/compose.yml), [.dockerignore](midnight-shelter-kiro/.dockerignore).

## What to host

- One long-running **Node 22.18+** process (`node --experimental-strip-types server/index.ts`, run by `npm start`). It serves the built `dist/` pages and the duel WebSocket at `/ws` on **one port** (default 4182).
- **Exactly one instance.** Duel rooms live in that process's memory. Two instances, or a restart or redeploy, end running duels. Story and Practice run in the browser and do not need the server except to load the page.
- The page and the socket must share an origin: `https://your-domain/` and `wss://your-domain/ws`. The proxy in front must pass the WebSocket upgrade.

## Runtime requirements

The existing server needs one long-running Node 22.18+ process (directly or in a container) that holds the duel rooms in memory and accepts same-origin WebSocket upgrades at `/ws`. Hosting only the static `dist/` files would serve Story and Practice but not private duels. The repository's [Dockerfile](midnight-shelter-kiro/Dockerfile), [compose.yml](midnight-shelter-kiro/compose.yml) and the Coolify steps in [DUELS.md](midnight-shelter-kiro/DUELS.md) describe this setup.

## Settings

| Variable | Set to |
|---|---|
| `HOST` | `0.0.0.0` (the Dockerfile sets it) |
| `PORT` | the exposed port (Dockerfile: 4182) |
| `MS_PUBLIC_ORIGIN` | the exact public origin, for example `https://your-domain` (required behind HTTPS, otherwise duel sockets are refused with 403) |
| `MS_ALLOWED_HOSTS` | extra bare host names for LAN use, comma separated |
| `MS_TRUSTED_PROXIES` | literal IPs of your proxy, so per-player limits work |

Health check: `GET /healthz` returns `200 ok`.

## Steps

```sh
cd midnight-shelter-kiro
docker build -t midnight-shelter-kiro:local .
docker run --rm -p 4193:4182 --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges midnight-shelter-kiro:local
```

For a host, build the same image with base directory `midnight-shelter-kiro`, expose 4182, set `MS_PUBLIC_ORIGIN`, add the health check, and open the public URL in two browsers to play one room. Loopback names are always allowed, so this local run needs no origin setting. Docker build and run were **not** executed during this preparation.

## Free access until judging ends

The rules require the entry to stay free and testable through judging (ends January 29, 2027). Keep the instance up with no login in front until then, or give judges the instructions in [SUBMISSION.md](SUBMISSION.md) to run it locally. Record the final URL in [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md).
