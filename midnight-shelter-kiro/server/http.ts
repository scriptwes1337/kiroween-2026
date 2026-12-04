// Static file handler for dist/: GET and HEAD only, streamed (never buffered whole), single-range requests for media,
// conditional requests, cache rules and security headers. Paths are confined to the root directory.
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

export const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.ttf': 'font/ttf',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

/** Vite's content-hashed bundle names (for example assets/index-Cy6A8RqO.js) never change, so they may be cached for a year. */
const HASHED = /^\/assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.(?:js|css)$/;

/**
 * Security headers on every response. The socket is same-origin; `connect-src` names it explicitly for the
 * request's own host because older browsers do not match ws:/wss: with 'self'. React sets inline `style=`
 * attributes, so style-src allows 'unsafe-inline'; scripts are only same-origin files.
 */
export function securityHeaders(hostHeader: string | undefined, allowedHosts: ReadonlySet<string>): Record<string, string> {
  const host = (hostHeader ?? '').trim().toLowerCase();
  const bare = /^(\[[^\]]+\]|[^:]+)(?::\d{1,5})?$/.exec(host)?.[1] ?? '';
  const sockets = bare && allowedHosts.has(bare) ? ` ws://${host} wss://${host}` : '';
  return {
    'content-security-policy': `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; font-src 'self'; connect-src 'self'${sockets}; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-frame-options': 'DENY',
    'cross-origin-opener-policy': 'same-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  };
}

/** Maps a URL path to a file inside root, or null for anything outside it, encoded nulls or bad escapes. */
export function resolveStatic(root: string, urlPath: string): string | null {
  let decoded: string;
  try { decoded = decodeURIComponent((urlPath.split('?')[0] ?? '/').split('#')[0] ?? '/'); } catch { return null; }
  if (decoded.includes('\0') || decoded.includes('\\') || !decoded.startsWith('/')) return null;
  if (decoded.split('/').some(seg => seg.startsWith('.') && seg !== '')) return null; // no dotfiles, no '..'
  const file = normalize(join(root, decoded === '/' ? 'index.html' : decoded));
  return file === root || file.startsWith(root + sep) ? file : null;
}

type Range = { start: number; end: number } | 'invalid' | null;
/** Single byte range only ("bytes=a-b", "bytes=a-", "bytes=-n"); multi-range or malformed headers are 'invalid'. */
export function parseRange(header: string | undefined, size: number): Range {
  if (!header) return null;
  if (size <= 0) return 'invalid';
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === '' && m[2] === '')) return 'invalid';
  if (m[1] === '') {
    const n = Number(m[2]);
    if (n === 0) return 'invalid';
    return { start: Math.max(0, size - n), end: size - 1 };
  }
  const start = Number(m[1]);
  const end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || end < start) return 'invalid';
  return { start, end };
}

export interface StaticOptions { root: string; allowedHosts: ReadonlySet<string> }

export function createStaticHandler(opts: StaticOptions): (req: IncomingMessage, res: ServerResponse) => void {
  let realRoot: string | null = null;
  return (req, res) => {
    const headers = securityHeaders(req.headers.host, opts.allowedHosts);
    const send = (status: number, body: string, extra: Record<string, string> = {}) => {
      res.writeHead(status, { ...headers, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'content-length': String(Buffer.byteLength(body)), ...extra });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const url = req.url ?? '/';
    if (req.method !== 'GET' && req.method !== 'HEAD') { send(405, 'method not allowed', { allow: 'GET, HEAD' }); return; }
    if ((url.split('?')[0] ?? '') === '/healthz') { send(200, 'ok'); return; }
    if (url.length > 2048) { send(414, 'uri too long'); return; }
    const file = resolveStatic(opts.root, url);
    if (!file) { send(400, 'bad request'); return; }
    void (async () => {
      try {
        realRoot ??= await realpath(opts.root);
        const real = await realpath(file);
        if (real !== realRoot && !real.startsWith(realRoot + sep)) throw new Error('outside root');
        const info = await stat(real);
        if (!info.isFile()) throw new Error('not a file');
        const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
        const path = url.split('?')[0] ?? '/';
        const base: Record<string, string> = {
          ...headers, 'content-type': TYPES[extname(real).toLowerCase()] ?? 'application/octet-stream', etag, 'last-modified': info.mtime.toUTCString(),
          'accept-ranges': 'bytes', 'cache-control': HASHED.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache',
        };
        const inm = req.headers['if-none-match'];
        if (inm && inm.split(',').map(x => x.trim()).includes(etag)) { res.writeHead(304, base); res.end(); return; }
        const range = parseRange(typeof req.headers.range === 'string' ? req.headers.range : undefined, info.size);
        if (range === 'invalid') { res.writeHead(416, { ...base, 'content-range': `bytes */${info.size}`, 'content-length': '0' }); res.end(); return; }
        const start = range ? range.start : 0;
        const end = range ? range.end : info.size - 1;
        const length = info.size === 0 ? 0 : end - start + 1;
        res.writeHead(range ? 206 : 200, { ...base, 'content-length': String(length), ...(range ? { 'content-range': `bytes ${start}-${end}/${info.size}` } : {}) });
        if (req.method === 'HEAD' || length === 0) { res.end(); return; }
        const stream = createReadStream(real, { start, end });
        stream.on('error', () => res.destroy());
        res.on('close', () => stream.destroy());
        stream.pipe(res);
      } catch {
        if (!res.headersSent) send(404, 'not found'); else res.destroy();
      }
    })();
  };
}
