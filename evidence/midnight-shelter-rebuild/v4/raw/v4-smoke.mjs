// v4 smoke: real HTTP and two real WebSocket clients against a running server. Usage: node smoke.mjs <base> <lanBase?>
import { WebSocket } from '/Users/wellesley/hackathons/last-bus-teletext-v2/midnight-shelter-kiro/node_modules/ws/wrapper.mjs';
const base = process.argv[2]; const alt = process.argv[3];
let fails = 0;
const ok = (label, cond, detail = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? '  (' + detail + ')' : ''}`); if (!cond) fails++; };
const look = { skin: 'sand', hairStyle: 'short', hairColor: 'brown', height: 'average', build: 'average', robe: 'oxblood', staff: 'ember', gear: 'none' };
async function http(b) {
  const h = await fetch(`${b}/healthz`); ok(`${b} GET /healthz 200 ok`, h.status === 200 && (await h.text()) === 'ok');
  const i = await fetch(`${b}/`, { method: 'HEAD' }); ok(`${b} HEAD / 200 with CSP and nosniff`, i.status === 200 && /frame-ancestors 'none'/.test(i.headers.get('content-security-policy') ?? '') && i.headers.get('x-content-type-options') === 'nosniff', i.headers.get('content-security-policy')?.slice(-120));
  const r = await fetch(`${b}/video/clown-intro.mp4`, { headers: { range: 'bytes=0-1023' } }); const body = await r.arrayBuffer();
  ok(`${b} Range on an MP4 gives 206 and 1024 bytes`, r.status === 206 && body.byteLength === 1024 && /^bytes 0-1023\/\d+$/.test(r.headers.get('content-range') ?? ''), r.headers.get('content-range'));
  const p = await fetch(`${b}/`, { method: 'POST' }); ok(`${b} POST / is 405`, p.status === 405 && p.headers.get('allow') === 'GET, HEAD');
  const t = await fetch(`${b}/%2e%2e/package.json`); ok(`${b} encoded traversal refused`, t.status === 400 || t.status === 404, String(t.status));
}
function open(b, headers = {}) {
  const u = new URL(b); return new Promise((res, rej) => {
    const ws = new WebSocket(`ws://${u.host}/ws`, { headers: { Origin: u.origin, ...headers } });
    const msgs = []; ws.on('message', d => msgs.push(JSON.parse(String(d))));
    ws.once('open', () => res({ ws, msgs })); ws.once('unexpected-response', (_q, r) => rej(Object.assign(new Error('refused'), { status: r.statusCode }))); ws.once('error', rej);
  });
}
const wait = async (c, t, ms = 5000) => { const end = Date.now() + ms; for (;;) { const m = c.msgs.find(x => x.t === t); if (m) return m; if (Date.now() > end) throw new Error(`timeout ${t}`); await new Promise(r => setTimeout(r, 20)); } };
async function duel(hostBase, guestBase) {
  const a = await open(hostBase); const b = await open(guestBase);
  a.ws.send(JSON.stringify({ t: 'create', name: 'Ada', look }));
  const room = await wait(a, 'room');
  ok('host creates a room with a 6-character code', /^[A-Z2-9]{6}$/.test(room.code), room.code);
  b.ws.send(JSON.stringify({ t: 'join', code: room.code, name: 'Bo', look }));
  const rb = await wait(b, 'room'); ok('guest joins as side b', rb.you === 'b');
  a.ws.send(JSON.stringify({ t: 'ready', on: true })); b.ws.send(JSON.stringify({ t: 'ready', on: true }));
  await wait(a, 'start'); await wait(b, 'start'); ok('both receive start (countdown)', true);
  const snap = await wait(a, 'snap', 6000); ok('after the 3 s countdown the server sends snapshots with a 3-card hand', snap.me.hand.length === 3 && snap.me.spirit === 100);
  b.ws.close();
  const end = await wait(a, 'end', 5000); ok('guest leaving ends the match with a clear result for the host', end.reason === 'opponent-left' && end.winner === 'a');
  a.ws.close();
}
async function refused(b) {
  const u = new URL(b);
  try { await open(b, { Origin: 'http://evil.example' }); ok('foreign Origin refused', false); } catch (e) { ok('foreign Origin refused with 403', e.status === 403, String(e.status)); }
  try { await open(b, { Host: `evil.example:${u.port}`, Origin: `http://evil.example:${u.port}` }); ok('rebinding Host refused', false); } catch (e) { ok('DNS-rebinding Host refused with 403', e.status === 403, String(e.status)); }
  try { const c = await open(b, { 'X-Forwarded-For': '1.2.3.4' }); ok('a client X-Forwarded-For is just ignored (connection still accepted)', true); c.ws.close(); } catch (e) { ok('xff ignored', false, String(e.status)); }
}
await http(base); if (alt) await http(alt);
await duel(base, alt ?? base);
await refused(base);
console.log(fails ? `smoke: ${fails} failed` : 'smoke: all passed');
process.exit(fails ? 1 : 0);
