// Same-origin server: static dist/ plus the private duel WebSocket at /ws (server/duels.ts), on one port.
// Configuration comes from the environment (server/config.ts); see DUELS.md for LAN and container use.
// One process holds every room in memory: a restart ends all matches, and more than one instance would split rooms.
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigError, clientAddressFor, isLoopbackBind, parseConfig } from './config.ts';
import { attachDuels, DEFAULT_ALLOWED_HOSTS } from './duels.ts';
import { createStaticHandler } from './http.ts';

let cfg;
try { cfg = parseConfig(process.env); } catch (e) {
  if (e instanceof ConfigError) { console.error(`Midnight Shelter: configuration error: ${e.message}`); process.exit(2); }
  throw e;
}
const root = cfg.dist ? resolve(cfg.dist) : resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const server = createServer(createStaticHandler({ root, allowedHosts: new Set(cfg.allowedHosts) }));
server.headersTimeout = 20_000;
server.requestTimeout = 30_000;
server.keepAliveTimeout = 5_000;

const duels = attachDuels(server, {
  allowedHosts: cfg.allowedHosts,
  allowedOrigins: cfg.allowedOrigins,
  ...(cfg.trustedProxies.length > 0 ? { clientAddress: clientAddressFor(cfg.trustedProxies) } : {}),
});
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => { void duels.close().then(() => server.close(() => process.exit(0))); setTimeout(() => process.exit(0), 3000).unref(); });

if (!isLoopbackBind(cfg.host) && cfg.allowedHosts.length === DEFAULT_ALLOWED_HOSTS.length) {
  console.warn('Midnight Shelter: listening beyond this computer, but only loopback host names are allowed for duels. Set MS_ALLOWED_HOSTS (LAN address or name) or MS_PUBLIC_ORIGIN, or remote duel sockets get 403.');
}
server.listen(cfg.port, cfg.host, () => {
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : cfg.port;
  const shown = cfg.host.includes(':') ? `[${cfg.host}]` : cfg.host;
  console.log(`Midnight Shelter (rebuild) on http://${shown}:${port}/  duel hosts: ${cfg.allowedHosts.join(', ')}${cfg.publicOrigin ? `  public origin: ${cfg.publicOrigin}` : ''}${cfg.trustedProxies.length ? `  trusted proxies: ${cfg.trustedProxies.length}` : ''}`);
});
