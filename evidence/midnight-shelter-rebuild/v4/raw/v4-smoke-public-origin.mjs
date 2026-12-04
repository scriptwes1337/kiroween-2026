import { WebSocket } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/node_modules/ws/wrapper.mjs';
const port = process.argv[2];
const tryOpen = h => new Promise(res => { const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: h }); ws.once('open', () => { ws.close(); res('open'); }); ws.once('unexpected-response', (_q, r) => res(String(r.statusCode))); ws.once('error', e => res('error ' + e.message)); });
const cases = [
  ['proxy-forwarded upgrade for the public origin (Host + Origin as Traefik passes them)', { Host: 'duel.example.test', Origin: 'https://duel.example.test', 'X-Forwarded-For': '198.51.100.7', 'X-Forwarded-Proto': 'https' }, 'open'],
  ['same, foreign Origin', { Host: 'duel.example.test', Origin: 'https://evil.example' }, '403'],
  ['unknown Host', { Host: 'other.example.test', Origin: 'https://other.example.test' }, '403'],
];
let f = 0;
for (const [l, h, want] of cases) { const got = await tryOpen(h); console.log(`${got === want ? 'PASS' : 'FAIL'}  ${l}: ${got}`); if (got !== want) f++; }
import { request } from 'node:http';
const csp = await new Promise(res => request({ host: '127.0.0.1', port, path: '/', headers: { Host: 'duel.example.test' } }, m => { m.resume(); res(String(m.headers['content-security-policy'] ?? '')); }).end());
console.log(`${/wss:\/\/duel\.example\.test/.test(csp) ? 'PASS' : 'FAIL'}  CSP names wss://duel.example.test for the public host`); if (!/wss:\/\/duel\.example\.test/.test(csp)) f++;
process.exit(f ? 1 : 0);
