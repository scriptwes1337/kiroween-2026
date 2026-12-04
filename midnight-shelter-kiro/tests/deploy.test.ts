// Deployment tests: environment parsing, the static handler (methods, health, paths, ranges, caching, headers) on an
// ephemeral HTTP server with a temporary root, and trusted-proxy client addresses over real WebSocket upgrades.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import type { IncomingMessage, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { WebSocket } from 'ws';
import { ConfigError, clientAddressFor, isLoopbackBind, parseConfig, parsePublicOrigin } from '../server/config.ts';
import { attachDuels } from '../server/duels.ts';
import { createStaticHandler, parseRange, resolveStatic } from '../server/http.ts';

const tmp = mkdtempSync(join(tmpdir(), 'ms-deploy-'));
const root = join(tmp, 'dist');
mkdirSync(join(root, 'assets'), { recursive: true });
writeFileSync(join(root, 'index.html'), '<!doctype html><title>t</title>');
writeFileSync(join(root, 'assets', 'index-Ab12Cd34.js'), 'console.log(1)');
writeFileSync(join(root, 'assets', 'archive.webp'), Buffer.alloc(1000, 7));
writeFileSync(join(root, '.secret'), 'no');
writeFileSync(join(tmp, 'outside.txt'), 'outside');
symlinkSync(join(tmp, 'outside.txt'), join(root, 'link.txt'));
const servers: Server[] = [];
after(async () => { for (const s of servers) await new Promise<void>(r => { s.close(() => r()); s.closeAllConnections(); }); rmSync(tmp, { recursive: true, force: true }); });

async function boot(): Promise<number> {
  const s = createServer(createStaticHandler({ root, allowedHosts: new Set(['localhost', '127.0.0.1', '[::1]']) }));
  servers.push(s);
  await new Promise<void>(r => s.listen(0, '127.0.0.1', r));
  return (s.address() as AddressInfo).port;
}
function get(port: number, path: string, opts: { method?: string; headers?: Record<string, string> } = {}): Promise<{ status: number; headers: IncomingMessage['headers']; body: Buffer }> {
  return new Promise((res, rej) => {
    const r = request({ host: '127.0.0.1', port, path, method: opts.method ?? 'GET', headers: opts.headers }, m => {
      const chunks: Buffer[] = [];
      m.on('data', c => chunks.push(c));
      m.on('end', () => res({ status: m.statusCode ?? 0, headers: m.headers, body: Buffer.concat(chunks) }));
    });
    r.on('error', rej);
    r.end();
  });
}

describe('environment contract', () => {
  it('defaults: loopback bind, port 4182, loopback duel hosts only, no proxies trusted', () => {
    const c = parseConfig({});
    assert.equal(c.host, '127.0.0.1');
    assert.equal(c.port, 4182);
    assert.deepEqual(c.allowedHosts, ['localhost', '127.0.0.1', '[::1]']);
    assert.deepEqual(c.trustedProxies, []);
    assert.equal(c.publicOrigin, null);
    assert.equal(isLoopbackBind(c.host), true);
  });

  it('container and LAN values', () => {
    const c = parseConfig({ HOST: '0.0.0.0', PORT: '4193', MS_ALLOWED_HOSTS: '192.168.1.20, My-Mac.local' });
    assert.equal(c.host, '0.0.0.0');
    assert.equal(c.port, 4193);
    assert.deepEqual(c.allowedHosts.slice(3), ['192.168.1.20', 'my-mac.local']);
    assert.equal(isLoopbackBind('0.0.0.0'), false);
  });

  it('MS_PUBLIC_ORIGIN adds exactly that host and that origin', () => {
    const c = parseConfig({ MS_PUBLIC_ORIGIN: 'https://Duel.Example.com' });
    assert.equal(c.publicOrigin, 'https://duel.example.com');
    assert.deepEqual(c.allowedOrigins, ['https://duel.example.com']);
    assert.ok(c.allowedHosts.includes('duel.example.com'));
    assert.deepEqual(parsePublicOrigin('https://duel.example.com/'), { origin: 'https://duel.example.com', host: 'duel.example.com' });
    assert.equal(parsePublicOrigin('https://duel.example.com:8443').origin, 'https://duel.example.com:8443');
  });

  it('rejects bad values instead of guessing', () => {
    const bad: Record<string, string | undefined>[] = [
      { HOST: 'example.com' }, { HOST: '0.0.0.0; rm' }, { PORT: '70000' }, { PORT: '-1' }, { PORT: 'abc' },
      { MS_ALLOWED_HOSTS: 'duel.example.com:443' }, { MS_ALLOWED_HOSTS: 'https://duel.example.com' }, { MS_ALLOWED_HOSTS: 'user@host' }, { MS_ALLOWED_HOSTS: 'a/b' },
      { MS_PUBLIC_ORIGIN: 'duel.example.com' }, { MS_PUBLIC_ORIGIN: 'ftp://duel.example.com' }, { MS_PUBLIC_ORIGIN: 'https://duel.example.com/play' },
      { MS_PUBLIC_ORIGIN: 'https://u:p@duel.example.com' }, { MS_PUBLIC_ORIGIN: 'https://duel.example.com/?x=1' }, { MS_PUBLIC_ORIGIN: 'https://duel.example.com/#a' },
      { MS_TRUSTED_PROXIES: '10.0.0.0/8' }, { MS_TRUSTED_PROXIES: 'traefik' }, { MS_TRUSTED_PROXIES: Array.from({ length: 17 }, (_, i) => `10.0.0.${i}`).join(',') },
    ];
    for (const env of bad) assert.throws(() => parseConfig(env), ConfigError, JSON.stringify(env));
  });

  it('trusted proxies are literal IPs, normalised', () => {
    assert.deepEqual(parseConfig({ MS_TRUSTED_PROXIES: '10.0.1.5, ::ffff:172.18.0.2, FD00::1' }).trustedProxies, ['10.0.1.5', '172.18.0.2', 'fd00::1']);
  });
});

describe('client address behind a proxy', () => {
  const req = (remote: string, xff?: string | string[]) => ({ socket: { remoteAddress: remote }, headers: xff === undefined ? {} : { 'x-forwarded-for': xff } }) as unknown as IncomingMessage;
  const fn = clientAddressFor(['10.0.0.2', '10.0.0.3']);
  it('ignores X-Forwarded-For from any peer that is not listed', () => {
    assert.equal(fn(req('203.0.113.9', '1.2.3.4')), '203.0.113.9');
    assert.equal(clientAddressFor([])(req('10.0.0.2', '1.2.3.4')), '10.0.0.2');
  });
  it('from a listed proxy takes the right-most entry that is not itself a listed proxy', () => {
    assert.equal(fn(req('10.0.0.2', '6.6.6.6, 198.51.100.7')), '198.51.100.7', 'a client cannot spoof by prepending');
    assert.equal(fn(req('::ffff:10.0.0.2', '198.51.100.7, 10.0.0.3')), '198.51.100.7');
    assert.equal(fn(req('10.0.0.2', ['198.51.100.8', '10.0.0.3'])), '198.51.100.8');
  });
  it('malformed, missing or oversized headers fall back to the socket address', () => {
    assert.equal(fn(req('10.0.0.2')), '10.0.0.2');
    assert.equal(fn(req('10.0.0.2', 'not-an-ip')), '10.0.0.2');
    assert.equal(fn(req('10.0.0.2', '10.0.0.3')), '10.0.0.2');
    assert.equal(fn(req('10.0.0.2', `${'1.1.1.1,'.repeat(400)}1.1.1.1`)), '10.0.0.2');
  });

  it('over a real socket: a trusted proxy spreads players across per-address limits; spoofing from others does not', async () => {
    const http = createServer();
    servers.push(http);
    const duels = attachDuels(http, { tickMs: 0, heartbeatMs: 0, clientAddress: clientAddressFor(['127.0.0.1']), perIp: { maxClients: 1 } });
    await new Promise<void>(r => http.listen(0, '127.0.0.1', r));
    const port = (http.address() as AddressInfo).port;
    const open = (xff?: string) => new Promise<WebSocket>((res, rej) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: xff ? { 'X-Forwarded-For': xff } : {} });
      ws.once('open', () => res(ws)); ws.once('unexpected-response', (_q, r) => rej(Object.assign(new Error('refused'), { status: r.statusCode }))); ws.once('error', rej);
    });
    const a = await open('198.51.100.1');
    const b = await open('198.51.100.2');
    await assert.rejects(open('198.51.100.1'), (e: { status: number }) => e.status === 503, 'the same client address is still bounded');
    assert.equal(duels.clientCount(), 2);
    a.terminate(); b.terminate();
    await duels.close();
    // Without a trusted proxy the header is ignored: all three connections share 127.0.0.1.
    const http2 = createServer();
    servers.push(http2);
    const d2 = attachDuels(http2, { tickMs: 0, heartbeatMs: 0, perIp: { maxClients: 1 } });
    await new Promise<void>(r => http2.listen(0, '127.0.0.1', r));
    const port2 = (http2.address() as AddressInfo).port;
    const c1 = await new Promise<WebSocket>((res, rej) => { const ws = new WebSocket(`ws://127.0.0.1:${port2}/ws`, { headers: { 'X-Forwarded-For': '198.51.100.1' } }); ws.once('open', () => res(ws)); ws.once('error', rej); });
    await assert.rejects(new Promise((res, rej) => { const ws = new WebSocket(`ws://127.0.0.1:${port2}/ws`, { headers: { 'X-Forwarded-For': '198.51.100.2' } }); ws.once('open', res); ws.once('unexpected-response', (_q, r) => rej(Object.assign(new Error('x'), { status: r.statusCode }))); ws.once('error', rej); }), (e: { status: number }) => e.status === 503);
    c1.terminate();
    await d2.close();
  });
});

describe('static handler', () => {
  it('/healthz answers 200 ok with no-store and no private data', async () => {
    const port = await boot();
    const r = await get(port, '/healthz');
    assert.equal(r.status, 200);
    assert.equal(r.body.toString(), 'ok');
    assert.equal(r.headers['cache-control'], 'no-store');
    const h = await get(port, '/healthz', { method: 'HEAD' });
    assert.equal(h.status, 200);
    assert.equal(h.body.length, 0);
  });

  it('GET and HEAD only; other methods get 405 with Allow', async () => {
    const port = await boot();
    for (const m of ['POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH']) {
      const r = await get(port, '/', { method: m });
      assert.equal(r.status, 405, m);
      assert.equal(r.headers.allow, 'GET, HEAD');
    }
    const h = await get(port, '/', { method: 'HEAD' });
    assert.equal(h.status, 200);
    assert.equal(h.body.length, 0);
    assert.equal(h.headers['content-length'], String('<!doctype html><title>t</title>'.length));
  });

  it('paths stay inside the root: traversal, encoded traversal, nulls, backslashes, dotfiles and symlinks out are refused', async () => {
    const port = await boot();
    for (const p of ['/../outside.txt', '/%2e%2e/outside.txt', '/assets/%2e%2e/%2e%2e/outside.txt', '/%00', '/a%5c..%5coutside.txt', '/.secret', '/%E0%A4%A']) {
      const r = await get(port, p);
      assert.ok(r.status === 400 || r.status === 404, `${p} -> ${r.status}`);
      assert.ok(!r.body.toString().includes('outside') && !r.body.toString().includes('no'), p);
    }
    assert.equal((await get(port, '/link.txt')).status, 404, 'a symlink that leaves the root is not served');
    assert.equal(resolveStatic(root, '/../x'), null);
    assert.equal(resolveStatic(root, '/'), join(root, 'index.html'));
  });

  it('caching: hashed bundles immutable for a year, everything else revalidates; ETag gives 304', async () => {
    const port = await boot();
    const js = await get(port, '/assets/index-Ab12Cd34.js');
    assert.equal(js.headers['cache-control'], 'public, max-age=31536000, immutable');
    const html = await get(port, '/');
    assert.equal(html.headers['cache-control'], 'no-cache');
    assert.equal((await get(port, '/assets/archive.webp')).headers['cache-control'], 'no-cache', 'unhashed public media are not marked immutable');
    const again = await get(port, '/', { headers: { 'if-none-match': String(html.headers.etag) } });
    assert.equal(again.status, 304);
    assert.equal(again.body.length, 0);
  });

  it('single ranges for media: 206 with Content-Range, suffix ranges, and 416 for invalid ones', async () => {
    const port = await boot();
    const r = await get(port, '/assets/archive.webp', { headers: { range: 'bytes=10-19' } });
    assert.equal(r.status, 206);
    assert.equal(r.headers['content-range'], 'bytes 10-19/1000');
    assert.equal(r.body.length, 10);
    const tail = await get(port, '/assets/archive.webp', { headers: { range: 'bytes=-100' } });
    assert.equal(tail.headers['content-range'], 'bytes 900-999/1000');
    assert.equal(tail.body.length, 100);
    for (const bad of ['bytes=1000-', 'bytes=5-2', 'bytes=0-1,4-5', 'items=0-1', 'bytes=-0']) {
      const x = await get(port, '/assets/archive.webp', { headers: { range: bad } });
      assert.equal(x.status, 416, bad);
      assert.equal(x.headers['content-range'], 'bytes */1000');
    }
    assert.deepEqual(parseRange('bytes=0-', 5), { start: 0, end: 4 });
    assert.deepEqual(parseRange('bytes=2-99', 5), { start: 2, end: 4 });
    assert.equal(parseRange(undefined, 5), null);
    assert.equal(parseRange('bytes=-5', 0), 'invalid', 'an empty file has no satisfiable range');
  });

  it('security headers on every response, with the duel socket named for an allowed Host only', async () => {
    const port = await boot();
    for (const p of ['/', '/healthz', '/missing', '/assets/archive.webp']) {
      const r = await get(port, p);
      assert.equal(r.headers['x-content-type-options'], 'nosniff', p);
      assert.equal(r.headers['referrer-policy'], 'no-referrer');
      assert.equal(r.headers['x-frame-options'], 'DENY');
      assert.match(String(r.headers['content-security-policy']), /frame-ancestors 'none'/);
      assert.match(String(r.headers['content-security-policy']), /script-src 'self';/);
    }
    const ok = await get(port, '/', { headers: { host: `localhost:${port}` } });
    assert.match(String(ok.headers['content-security-policy']), new RegExp(`connect-src 'self' ws://localhost:${port} wss://localhost:${port};`));
    const evil = await get(port, '/', { headers: { host: 'evil.example' } });
    assert.match(String(evil.headers['content-security-policy']), /connect-src 'self';/);
  });

  it('missing files are 404 and the body is streamed, not buffered (large file arrives intact)', async () => {
    const big = Buffer.alloc(3 * 1024 * 1024, 1);
    writeFileSync(join(root, 'assets', 'big.mp4'), big);
    const port = await boot();
    assert.equal((await get(port, '/nope.js')).status, 404);
    const r = await get(port, '/assets/big.mp4');
    assert.equal(r.status, 200);
    assert.equal(r.headers['content-type'], 'video/mp4');
    assert.equal(r.body.length, big.length);
  });
});
