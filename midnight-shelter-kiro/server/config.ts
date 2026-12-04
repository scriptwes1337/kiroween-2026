// Deployment configuration from environment variables. Pure: parses and validates, never reads files or the network.
// Invalid values are startup errors (the server refuses to start) rather than silent fallbacks.
import type { IncomingMessage } from 'node:http';
import { isIP } from 'node:net';
import { DEFAULT_ALLOWED_HOSTS } from './duels.ts';

export interface ServerConfig {
  /** Address to bind. Default 127.0.0.1 (this computer only). Containers and LAN use 0.0.0.0. */
  host: string;
  port: number;
  /** Bare host names accepted in the Host header of a duel socket upgrade (DNS rebinding guard). */
  allowedHosts: string[];
  /** Exact browser origins accepted besides "Origin equals Host". */
  allowedOrigins: string[];
  /** Literal proxy addresses whose X-Forwarded-For is believed (empty: never). */
  trustedProxies: string[];
  publicOrigin: string | null;
  /** Serve dist/ from here. */
  dist: string | null;
}

export const MAX_TRUSTED_PROXIES = 16;
export const MAX_EXTRA_HOSTS = 32;
const BIND_NAMES = new Set(['localhost']);

export class ConfigError extends Error {}

const list = (v: string | undefined): string[] => (v ?? '').split(',').map(x => x.trim()).filter(Boolean);
/** Socket addresses come as IPv4-mapped IPv6 on dual-stack sockets. */
export const plainAddress = (a: string): string => (a.startsWith('::ffff:') && isIP(a.slice(7)) === 4 ? a.slice(7) : a).toLowerCase();

function hostName(raw: string): string {
  const h = raw.trim().toLowerCase();
  if (isIP(h) === 6) return `[${h}]`;
  if (h.startsWith('[') && h.endsWith(']') && isIP(h.slice(1, -1)) === 6) return h;
  if (isIP(h) === 4) return h;
  // DNS name: letters, digits, hyphen, dots; each label 1-63; total up to 253.
  if (h.length > 253 || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/.test(h)) throw new ConfigError(`not a bare host name: "${raw}" (no scheme, port, path or user)`);
  return h;
}

/** Parses an exact public origin such as https://duel.example.com (no path, query, fragment or user). */
export function parsePublicOrigin(raw: string): { origin: string; host: string } {
  let u: URL;
  try { u = new URL(raw); } catch { throw new ConfigError(`MS_PUBLIC_ORIGIN is not a URL: "${raw}"`); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new ConfigError('MS_PUBLIC_ORIGIN must start with https:// (or http:// for a LAN)');
  if (u.username || u.password) throw new ConfigError('MS_PUBLIC_ORIGIN must not contain a user or password');
  if (u.pathname !== '/' || u.search || u.hash || /[?#]/.test(raw) || /^[a-z]+:\/\/[^/]+\/./i.test(raw)) throw new ConfigError('MS_PUBLIC_ORIGIN must be an origin only (no path, query or fragment)');
  return { origin: u.origin.toLowerCase(), host: hostName(u.hostname) };
}

export function parseConfig(env: Record<string, string | undefined>): ServerConfig {
  const host = (env.HOST ?? '127.0.0.1').trim();
  if (!(isIP(host) || BIND_NAMES.has(host))) throw new ConfigError(`HOST must be an IP address or localhost, got "${host}"`);
  const portRaw = (env.PORT ?? '4182').trim();
  if (!/^\d{1,5}$/.test(portRaw) || Number(portRaw) > 65535) throw new ConfigError(`PORT must be 0-65535, got "${portRaw}"`);
  const extra = list(env.MS_ALLOWED_HOSTS).map(hostName);
  if (extra.length > MAX_EXTRA_HOSTS) throw new ConfigError(`MS_ALLOWED_HOSTS lists more than ${MAX_EXTRA_HOSTS} names`);
  let publicOrigin: string | null = null;
  const allowedOrigins: string[] = [];
  if (env.MS_PUBLIC_ORIGIN && env.MS_PUBLIC_ORIGIN.trim()) {
    const p = parsePublicOrigin(env.MS_PUBLIC_ORIGIN.trim());
    publicOrigin = p.origin;
    allowedOrigins.push(p.origin);
    extra.push(p.host);
  }
  const trustedProxies = list(env.MS_TRUSTED_PROXIES).map(a => {
    if (!isIP(a)) throw new ConfigError(`MS_TRUSTED_PROXIES takes literal IP addresses only (no ranges or names), got "${a}"`);
    return plainAddress(a);
  });
  if (trustedProxies.length > MAX_TRUSTED_PROXIES) throw new ConfigError(`MS_TRUSTED_PROXIES lists more than ${MAX_TRUSTED_PROXIES} addresses`);
  return {
    host, port: Number(portRaw), allowedHosts: [...new Set([...DEFAULT_ALLOWED_HOSTS, ...extra])], allowedOrigins, trustedProxies, publicOrigin,
    dist: env.MS_DIST && env.MS_DIST.trim() ? env.MS_DIST.trim() : null,
  };
}

/**
 * Client address for per-address limits. The socket address, unless the socket belongs to one of the literal
 * trusted proxies; then the right-most X-Forwarded-For entry that is a valid IP and not itself a trusted proxy.
 * Anything malformed falls back to the socket address. The header is never read from any other peer.
 */
export function clientAddressFor(trusted: readonly string[]): (req: IncomingMessage) => string {
  const set = new Set(trusted.map(plainAddress));
  return req => {
    const sock = plainAddress(req.socket.remoteAddress ?? 'unknown');
    if (!set.has(sock)) return sock;
    const raw = req.headers['x-forwarded-for'];
    const joined = Array.isArray(raw) ? raw.join(',') : (raw ?? '');
    if (joined.length > 2048) return sock;
    const hops = joined.split(',').map(x => x.trim()).filter(Boolean);
    for (let i = hops.length - 1; i >= 0; i--) {
      const hop = plainAddress(hops[i] as string);
      if (!isIP(hop)) return sock;
      if (!set.has(hop)) return hop;
    }
    return sock;
  };
}

export const isLoopbackBind = (host: string): boolean => host === 'localhost' || host === '::1' || /^127\./.test(host);
