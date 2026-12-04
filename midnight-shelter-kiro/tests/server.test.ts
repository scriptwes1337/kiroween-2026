// Real WebSocket tests against an ephemeral HTTP server (port 0). The duel runs the shared engine on the
// server; the tests only send ordinary client intents. Time is an injected clock so every outcome is deterministic.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, describe, it } from 'node:test';
import { WebSocket } from 'ws';
import { attachDuels, ipKey } from '../server/duels.ts';
import type { DuelHandle, DuelOptions } from '../server/duels.ts';
import { chapterById } from '../src/content/index.ts';
import { BALANCE } from '../src/shared/engine/balance.ts';
import { LOOK_KEYS, MAX_FRAME_BYTES, ROOM_CODE_ALPHABET, parseLook, projectLook } from '../src/shared/protocol.ts';
import { FIXED_HERO } from '../src/app/hero.ts';
import type { CardView, Look, ServerMessage, Side, Snapshot } from '../src/shared/protocol.ts';

type Msg = ServerMessage & Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
// v7: what the server stores for every seat (the fixed hero), whatever the client sends. Written out literally (batch 4
// fix): the old `parseLook(FIXED_HERO)` here was null, exactly like the server's, so the test agreed with the bug.
const HERO_LOOK: Look = { skin: 'umber', hairStyle: 'curls', hairColor: 'black', height: 'average', build: 'average', robe: 'oxblood', staff: 'ember', gear: 'none', avatarMode: 'painted', portrait: 'ember' } as Look;
describe('v7 fixed hero wire look (batch 4 duel crash fix)', () => {
  it('projectLook takes only the appearance keys of the fixed hero and validates them; parseLook stays strict', () => {
    assert.deepEqual(projectLook(FIXED_HERO as unknown as Record<string, unknown>), HERO_LOOK);
    assert.equal(parseLook(FIXED_HERO), null, 'the strict validator still rejects a record with profile fields');
    assert.equal(parseLook({ ...HERO_LOOK, bio: 'x' }), null);
    assert.equal(projectLook({ ...HERO_LOOK, robe: 'not-a-robe' }), null);
  });
});
const assertHeroLook = (l: unknown): void => {
  assert.ok(l && typeof l === 'object', 'the seat look is never null');
  assert.deepEqual(l, HERO_LOOK);
  assert.deepEqual(Object.keys(l as object).sort(), [...LOOK_KEYS].sort(), 'only the appearance keys are on the wire');
  assert.deepEqual(parseLook(l), HERO_LOOK, 'and they pass the strict validator');
  for (const k of ['name', 'pronouns', 'bio', 'voice']) assert.equal((l as Record<string, unknown>)[k], undefined, `no ${k} in the look`);
};
const look: Look = { skin: 'sand', hairStyle: 'short', hairColor: 'brown', height: 'average', build: 'average', robe: 'oxblood', staff: 'ember', gear: 'none' };
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const COUNTDOWN = 3000;

interface Harness { http: Server; url: string; port: number; clock: { t: number }; duels: DuelHandle; sent: { n: number }; clients: Client[]; close: () => Promise<void> }
const harnesses: Harness[] = [];

async function boot(opts: DuelOptions = {}): Promise<Harness> {
  const http = createServer((_req, res) => { res.writeHead(404).end(); });
  const clock = { t: 1000 };
  const duels = attachDuels(http, { now: () => clock.t, tickMs: 0, heartbeatMs: 0, countdownMs: COUNTDOWN, seed: () => 4242, ...opts });
  await new Promise<void>(r => http.listen(0, '127.0.0.1', r));
  const port = (http.address() as AddressInfo).port;
  const h: Harness = {
    http, port, url: `ws://127.0.0.1:${port}/ws`, clock, duels, sent: { n: 0 }, clients: [],
    async close() {
      for (const c of h.clients) c.ws.terminate();
      await duels.close();
      await new Promise<void>(r => { http.close(() => r()); http.closeAllConnections(); });
    },
  };
  harnesses.push(h);
  return h;
}
after(async () => { for (const h of harnesses) await h.close().catch(() => undefined); });

class Client {
  ws: WebSocket;
  msgs: Msg[] = [];
  cursor = 0;
  seq = 0;
  closeCode: number | null = null;
  h: Harness;
  constructor(h: Harness, ws: WebSocket) {
    this.h = h; this.ws = ws;
    ws.on('message', d => { this.msgs.push(JSON.parse(d.toString())); });
    ws.on('close', code => { this.closeCode = code; });
    h.clients.push(this);
  }
  static async connect(h: Harness, headers: Record<string, string> = {}, path = '/ws', autoPong = true): Promise<Client> {
    const ws = new WebSocket(`ws://127.0.0.1:${h.port}${path}`, { headers, autoPong });
    await new Promise<void>((res, rej) => { ws.once('open', () => res()); ws.once('error', rej); ws.once('unexpected-response', (_q, r) => rej(Object.assign(new Error('refused'), { status: r.statusCode }))); });
    return new Client(h, ws);
  }
  send(m: unknown): void { this.h.sent.n++; this.ws.send(JSON.stringify(m)); }
  sendRaw(s: string | Buffer, binary = false): void { this.h.sent.n++; this.ws.send(s, { binary }); }
  intent(kind: string, extra: Record<string, unknown> = {}): void { this.send({ t: 'intent', seq: this.seq++, kind, ...extra }); }
  count(t: string): number { return this.msgs.filter(m => m.t === t).length; }
  all(t: string): Msg[] { return this.msgs.filter(m => m.t === t); }
  last(t: string): Msg | undefined { return [...this.msgs].reverse().find(m => m.t === t); }
  async waitCount(t: string, n: number, ms = 3000): Promise<void> {
    const end = Date.now() + ms;
    while (this.count(t) < n) { if (Date.now() > end) throw new Error(`timeout waiting for ${n} ${t} (have ${this.count(t)})`); await sleep(2); }
  }
  /** Next not-yet-consumed message of this type. */
  async take(t: string, ms = 3000): Promise<Msg> {
    const end = Date.now() + ms;
    for (;;) {
      for (; this.cursor < this.msgs.length; this.cursor++) { const m = this.msgs[this.cursor] as Msg; if (m.t === t) { this.cursor++; return m; } }
      if (Date.now() > end) throw new Error(`timeout waiting for ${t}; got ${this.msgs.slice(this.cursor).map(m => m.t).join(',')}`);
      await sleep(2);
    }
  }
  async waitClose(ms = 3000): Promise<number> {
    const end = Date.now() + ms;
    while (this.closeCode === null) { if (Date.now() > end) throw new Error('timeout waiting for close'); await sleep(2); }
    return this.closeCode;
  }
}

/** Waits until the server has processed every frame sent so far by every client. */
async function settle(h: Harness): Promise<void> {
  const end = Date.now() + 3000;
  while (h.duels.stats().frames < h.sent.n) { if (Date.now() > end) throw new Error(`server processed ${h.duels.stats().frames} of ${h.sent.n} frames`); await sleep(1); }
  await sleep(1); // let the sockets deliver replies
}
/** Advance the injected clock, tick the server and wait for a fresh snapshot per client. */
async function pump(h: Harness, ms: number, ...cs: Client[]): Promise<Snapshot[]> {
  const before = cs.map(c => c.count('snap'));
  h.clock.t += ms;
  h.duels.tick();
  await Promise.all(cs.map((c, i) => c.waitCount('snap', (before[i] as number) + 1)));
  return cs.map(c => c.last('snap') as unknown as Snapshot);
}
const snapOf = async (h: Harness, c: Client): Promise<Snapshot> => (await pump(h, 0, c))[0] as Snapshot;

async function pair(h: Harness, a = 'Ada', b = 'Bo'): Promise<{ host: Client; guest: Client; code: string }> {
  const host = await Client.connect(h);
  const guest = await Client.connect(h);
  host.send({ t: 'create', name: a, look });
  const room = await host.take('room');
  const code = room.code as string;
  guest.send({ t: 'join', code, name: b, look: { ...look, robe: 'ink', hairColor: 'violet' } });
  await guest.take('room');
  await host.take('room');
  return { host, guest, code };
}
/** Create, join, both ready, run the countdown. Returns when both clients have their first playing snapshot. */
async function startDuel(h: Harness): Promise<{ a: Client; b: Client; code: string }> {
  const { host: a, guest: b, code } = await pair(h);
  a.send({ t: 'ready', on: true });
  b.send({ t: 'ready', on: true });
  await a.take('start');
  await b.take('start');
  await pump(h, COUNTDOWN, a, b);
  return { a, b, code };
}

const KEY_MS = 40; // 25 keys a second, about 300 WPM of letters
async function press(h: Harness, c: Client, key: string, ms = KEY_MS): Promise<void> {
  h.clock.t += ms;
  c.intent('key', { key });
  await settle(h);
}
async function typeText(h: Harness, c: Client, text: string, ms = KEY_MS): Promise<void> { for (const ch of text) await press(h, c, ch, ms); }
async function choose(h: Harness, c: Client, n: number): Promise<void> { c.intent('choose', { n }); await settle(h); }
/** Index (1-based) of the attack card with the highest power in a hand. */
const strongest = (hand: CardView[]): number => hand.reduce((best, c, i, all) => (c.power > (all[best] as CardView).power ? i : best), 0) + 1;
const weakest = (hand: CardView[]): number => hand.reduce((best, c, i, all) => (c.power > 0 && c.power < (all[best] as CardView).power ? i : best), strongest(hand) - 1) + 1;

/** Choose a card (when choosing) and type what is left of it. Returns the card that was cast. */
async function castCard(h: Harness, c: Client, pick: (hand: CardView[]) => number = strongest): Promise<CardView> {
  let s = await snapOf(h, c);
  assert.equal(s.me.stage, 'choose', `expected to choose, was ${s.me.stage}`);
  const n = pick(s.me.hand);
  const card = s.me.hand[n - 1] as CardView;
  await choose(h, c, n);
  s = await snapOf(h, c);
  assert.equal(s.me.stage, 'cast');
  const task = s.me.task as NonNullable<Snapshot['me']['task']>;
  assert.equal(task.text, card.text);
  await typeText(h, c, task.text.slice(task.typed.length));
  return card;
}


/** Answer an arrived curse from the defender's own snapshot (telegraph first, then the keys). */
async function defend(h: Harness, c: Client): Promise<boolean> {
  let s = await snapOf(h, c);
  if (!s.me.curse) return false;
  if (s.me.curse.phase === 'telegraph') s = (await pump(h, 1100, c))[0] as Snapshot;
  const cu = s.me.curse;
  if (!cu) return true;
  if (cu.kind === 'ink' || cu.kind === 'mirror') await typeText(h, c, cu.target);
  else if (cu.kind === 'bones' || cu.kind === 'storm') for (const k of cu.keys) await press(h, c, k);
  else for (const n of cu.names) await typeText(h, c, n);
  return true;
}
/** Type whatever is left of the current task, waiting out a jinx and repairing after a rewrite. */
async function finishTask(h: Harness, c: Client): Promise<void> {
  for (let guard = 0; guard < 12; guard++) {
    const s = await snapOf(h, c);
    const t = s.me.task;
    if (!t || (s.me.stage !== 'cast' && s.me.stage !== 'final')) return;
    if (s.me.jinx) { await pump(h, 1100, c); continue; }
    if (t.wrong) { for (let i = 0; i < t.wrong.length; i++) await press(h, c, 'Backspace'); continue; }
    await typeText(h, c, t.text.slice(t.typed.length));
  }
}

// ================================================================== lobby

describe('rooms, join and ready', () => {
  it('creates a room with a 6-character code from the unambiguous alphabet and assigns side a to the host', async () => {
    const h = await boot();
    const host = await Client.connect(h);
    host.send({ t: 'create', name: 'Ada', look });
    const room = await host.take('room');
    assert.match(room.code, /^[A-Z2-9]{6}$/);
    for (const ch of room.code) assert.ok(ROOM_CODE_ALPHABET.includes(ch));
    assert.equal(room.you, 'a');
    assert.equal(room.phase, 'lobby');
    // v7: the client's name and look are ignored: the host seat is the fixed hero "East Wayfarer".
    assert.deepEqual(room.players, [{ side: 'a', name: 'East Wayfarer', look: HERO_LOOK, ready: false }]);
    assertHeroLook(room.players[0]?.look);
    assert.equal(h.duels.roomCount(), 1);
  });

  it('a guest joins, sides are assigned by the server and both see the same two players (lowercase code accepted)', async () => {
    const h = await boot();
    const host = await Client.connect(h);
    const guest = await Client.connect(h);
    host.send({ t: 'create', name: 'Ada', look });
    const { code } = await host.take('room');
    guest.send({ t: 'join', code: String(code).toLowerCase(), name: 'Bo', look });
    const g = await guest.take('room');
    const hRoom = await host.take('room');
    assert.equal(g.you, 'b');
    assert.equal(hRoom.you, 'a');
    assert.deepEqual(g.players, hRoom.players);
    assert.deepEqual(g.players.map((p: { side: Side; name: string }) => [p.side, p.name]), [['a', 'East Wayfarer'], ['b', 'West Wayfarer']]);
    assert.deepEqual(Object.keys(g.players[0]).sort(), ['look', 'name', 'ready', 'side']);
  });

  it('wrong code, malformed code and a full room are refused with clear errors', async () => {
    const h = await boot();
    const { code } = await pair(h);
    const third = await Client.connect(h);
    third.send({ t: 'join', code, name: 'Cy', look });
    assert.equal((await third.take('error')).code, 'full');
    const missing = code === 'ZZZZZZ' ? 'YYYYYY' : 'ZZZZZZ';
    third.send({ t: 'join', code: missing, name: 'Cy', look });
    assert.equal((await third.take('error')).code, 'not-found');
    third.send({ t: 'join', code: 'AB0CDE', name: 'Cy', look });
    assert.equal((await third.take('error')).code, 'bad-field');
    assert.equal(h.duels.roomCount(), 1);
  });

  it('too many wrong codes close the connection', async () => {
    const h = await boot();
    const c = await Client.connect(h);
    for (let i = 0; i < 6; i++) c.send({ t: 'join', code: 'ZZZZZZ', name: 'Cy', look });
    assert.equal(await c.waitClose(), 1008);
  });

  it('a connection can be in only one room', async () => {
    const h = await boot();
    const { host, guest } = await pair(h);
    host.send({ t: 'create', name: 'Ada', look });
    assert.equal((await host.take('error')).code, 'already-in-room');
    guest.send({ t: 'join', code: 'ABCDEF', name: 'Bo', look });
    assert.equal((await guest.take('error')).code, 'already-in-room');
  });

  it('intents and ready before a room exist are refused', async () => {
    const h = await boot();
    const c = await Client.connect(h);
    c.send({ t: 'ready', on: true });
    assert.equal((await c.take('error')).code, 'no-room');
    c.intent('key', { key: 'a' });
    assert.equal((await c.take('error')).code, 'no-room');
  });

  it('one ready does not start; both ready send start with the countdown, names and looks and no snapshots yet', async () => {
    const h = await boot();
    const { host, guest } = await pair(h);
    host.send({ t: 'ready', on: true });
    await settle(h);
    assert.equal(h.duels.stats().matchesStarted, 0);
    const r = await guest.take('room');
    assert.equal(r.players[0].ready, true);
    guest.send({ t: 'ready', on: true });
    const sa = await host.take('start');
    const sb = await guest.take('start');
    assert.equal(sa.countdownMs, COUNTDOWN);
    // v7: seat names and the fixed hero look, whatever the clients sent (the guest sent robe 'ink').
    assert.deepEqual(sa.names, { a: 'East Wayfarer', b: 'West Wayfarer' });
    assert.deepEqual([sa.looks.a, sa.looks.b], [HERO_LOOK, HERO_LOOK]);
    assertHeroLook(sa.looks.a); assertHeroLook(sa.looks.b);
    assert.equal(sa.you, 'a');
    assert.equal(sb.you, 'b');
    assert.deepEqual(Object.keys(sa).sort(), ['countdownMs', 'looks', 'names', 't', 'you'], 'the seed is never sent');
    await pump(h, 100);
    assert.equal(host.count('snap'), 0, 'no snapshots during the countdown');
    assert.equal(h.duels.stats().matchesStarted, 1);
  });

  it('actions during the countdown are refused (not applied), then play begins on the clock', async () => {
    const h = await boot();
    const { host, guest } = await pair(h);
    host.send({ t: 'ready', on: true });
    guest.send({ t: 'ready', on: true });
    await host.take('start');
    host.intent('choose', { n: 1 });
    assert.equal((await host.take('error')).code, 'phase');
    host.send({ t: 'ready', on: false });
    assert.equal((await host.take('error')).code, 'phase');
    host.send({ t: 'ready', on: true }); // idempotent, no error
    await settle(h);
    h.clock.t += COUNTDOWN - 1;
    h.duels.tick();
    await settle(h);
    assert.equal(host.count('snap'), 0, 'one millisecond early');
    const [s] = await pump(h, 1, host, guest);
    assert.equal((s as Snapshot).me.stage, 'choose');
    assert.equal((s as Snapshot).me.hand.length, 3);
    assert.equal((host.last('room') as Msg).phase, 'playing');
  });

  it('double ready sent at the same moment starts exactly one match', async () => {
    const h = await boot();
    const { host, guest } = await pair(h);
    host.send({ t: 'ready', on: true });
    guest.send({ t: 'ready', on: true });
    host.send({ t: 'ready', on: true });
    guest.send({ t: 'ready', on: true });
    await settle(h);
    assert.equal(h.duels.stats().matchesStarted, 1);
    assert.equal(host.count('start'), 1);
    assert.equal(guest.count('start'), 1);
  });

  it('a guest leaving the lobby frees the slot; the host leaving closes the room', async () => {
    const h = await boot();
    const { host, guest, code } = await pair(h);
    guest.send({ t: 'leave' });
    const r = await host.take('room');
    assert.equal(r.players.length, 1);
    assert.equal(h.duels.roomCount(), 1);
    const guest2 = await Client.connect(h);
    guest2.send({ t: 'join', code, name: 'Cy', look });
    assert.equal((await guest2.take('room')).you, 'b');
    await host.take('room');
    host.send({ t: 'leave' });
    assert.equal((await guest2.take('closed')).reason, 'host-left');
    assert.equal(h.duels.roomCount(), 0);
  });
});

// ================================================================== validation over a real socket

describe('malformed and hostile frames', () => {
  it('malformed JSON, unknown types, extra fields and bad keys are answered with errors and change nothing', async () => {
    const h = await boot();
    const { a } = await startDuel(h);
    const before = await snapOf(h, a);
    a.sendRaw('{not json');
    assert.equal((await a.take('error')).code, 'bad-json');
    a.send({ t: 'cheat', hp: 100 });
    assert.equal((await a.take('error')).code, 'unknown-type');
    a.send({ t: 'intent', seq: 50, kind: 'key', key: 'a', side: 'b' });
    assert.equal((await a.take('error')).code, 'bad-field');
    a.send({ t: 'intent', seq: 51, kind: 'choose', n: 1, hp: 1000 });
    assert.equal((await a.take('error')).code, 'bad-field');
    a.send({ t: 'intent', seq: 52, kind: 'key', key: 'Enter' });
    assert.equal((await a.take('error')).code, 'bad-field');
    a.send({ t: 'intent', seq: 53, kind: 'pause' });
    assert.equal((await a.take('error')).code, 'unknown-type');
    a.send({ t: 'create', name: 'Ada', look: { ...look, bio: 'x' } });
    assert.equal((await a.take('error')).code, 'bad-field');
    const after = await snapOf(h, a);
    assert.deepEqual(after.me, before.me);
    assert.deepEqual(after.foe, before.foe);
  });

  it('an oversize frame closes the connection (1009) before it is parsed', async () => {
    const h = await boot();
    const c = await Client.connect(h);
    c.ws.send('x'.repeat(MAX_FRAME_BYTES + 1));
    assert.equal(await c.waitClose(), 1009);
    const c2 = await Client.connect(h);
    c2.ws.send(JSON.stringify({ t: 'leave', pad: 'y'.repeat(MAX_FRAME_BYTES) }));
    assert.equal(await c2.waitClose(), 1009);
  });

  it('a frame at exactly the limit is parsed (and rejected as a normal bad field)', async () => {
    const h = await boot();
    const c = await Client.connect(h);
    const base = JSON.stringify({ t: 'leave', p: '' });
    c.sendRaw(JSON.stringify({ t: 'leave', p: 'y'.repeat(MAX_FRAME_BYTES - base.length) }));
    assert.equal((await c.take('error')).code, 'bad-field');
    assert.equal(c.closeCode, null);
  });

  it('binary frames are refused', async () => {
    const h = await boot();
    const c = await Client.connect(h);
    c.sendRaw(Buffer.from([1, 2, 3]), true);
    assert.equal((await c.take('error')).code, 'bad-frame');
  });

  it('repeated malformed frames close the connection', async () => {
    const h = await boot({ maxStrikes: 3 });
    const c = await Client.connect(h);
    for (let i = 0; i < 3; i++) c.sendRaw('nope');
    assert.equal(await c.waitClose(), 1008);
  });

  it('a stale or repeated intent seq is refused and not applied', async () => {
    const h = await boot();
    const { a } = await startDuel(h);
    const s0 = await snapOf(h, a);
    a.send({ t: 'intent', seq: 5, kind: 'choose', n: 1 });
    await settle(h);
    a.send({ t: 'intent', seq: 5, kind: 'choose', n: 2 });
    assert.equal((await a.take('error')).code, 'bad-field');
    const s1 = await snapOf(h, a);
    assert.equal(s1.ack, 5);
    assert.equal(s1.me.task?.cardId, (s0.me.hand[0] as CardView).id);
  });
});

describe('rate limiting', () => {
  it('floods are dropped with a rate-limit error and recover as time passes', async () => {
    const h = await boot({ rate: { burst: 5, perSecond: 10 } });
    const { host } = await pair(h).then(p => ({ host: p.host }));
    for (let i = 0; i < 20; i++) host.send({ t: 'ready', on: false });
    await settle(h);
    assert.ok(h.duels.stats().rateLimited > 0);
    assert.equal(host.all('error').filter(e => e.code === 'rate-limit').length, 1, 'one warning per second, not one per frame');
    h.clock.t += 1000;
    host.send({ t: 'ready', on: false });
    await settle(h);
    assert.equal(host.all('error').filter(e => e.code === 'rate-limit').length, 1);
    assert.equal(host.closeCode, null);
  });

  it('a flood that never stops closes the connection', async () => {
    const h = await boot({ rate: { burst: 2, perSecond: 1 } });
    const c = await Client.connect(h);
    for (let i = 0; i < 520; i++) c.send({ t: 'ready', on: false });
    assert.equal(await c.waitClose(), 1008);
  });

  it('does not penalise fast legitimate typing with corrections: 120 WPM and 240 WPM (default limits)', async () => {
    const h = await boot();
    const { a } = await startDuel(h);
    await choose(h, a, 1);
    // 120 WPM of letters is 10 keys a second; 240 WPM is 20. Every fifth key is a wrong key followed by Backspace.
    for (const gap of [100, 50]) {
      let sent = 0;
      for (let i = 0; i < 300; i++) {
        await press(h, a, i % 5 === 4 ? '#' : 'q', gap);
        sent++;
        if (i % 5 === 4) { await press(h, a, 'Backspace', gap); sent++; }
      }
      assert.ok(sent >= 360);
    }
    assert.equal(h.duels.stats().rateLimited, 0);
    assert.equal(a.all('error').filter(e => e.code === 'rate-limit').length, 0);
  });

  it('rate boundaries: a burst of 40 passes and the 41st is dropped; one second later 30 more pass and the 31st is dropped', async () => {
    const h = await boot();
    const { a } = await startDuel(h);
    h.clock.t += 5000; // full bucket
    for (let i = 0; i < 40; i++) a.intent('key', { key: 'Backspace' });
    await settle(h);
    assert.equal(h.duels.stats().rateLimited, 0);
    a.intent('key', { key: 'Backspace' });
    await settle(h);
    assert.equal(h.duels.stats().rateLimited, 1);
    h.clock.t += 1000; // refills exactly 30 tokens
    for (let i = 0; i < 30; i++) a.intent('key', { key: 'Backspace' });
    await settle(h);
    assert.equal(h.duels.stats().rateLimited, 1);
    a.intent('key', { key: 'Backspace' });
    await settle(h);
    assert.equal(h.duels.stats().rateLimited, 2);
  });

  it('a sustained 29 frames a second is never limited; a sustained 40 a second is', async () => {
    const h = await boot();
    const { a } = await startDuel(h);
    h.clock.t += 5000;
    for (let i = 0; i < 400; i++) { h.clock.t += 34; a.intent('key', { key: 'Backspace' }); await settle(h); }
    assert.equal(h.duels.stats().rateLimited, 0, '34 ms is 29.4 per second');
    h.clock.t += 5000;
    for (let i = 0; i < 400; i++) { h.clock.t += 25; a.intent('key', { key: 'Backspace' }); await settle(h); }
    assert.ok(h.duels.stats().rateLimited > 50, `limited ${h.duels.stats().rateLimited} of 400 at 40 per second`);
  });
});

describe('per-address bounds', () => {
  it('ipKey: IPv4 as is, IPv4-mapped unwrapped, IPv6 grouped by /64', () => {
    assert.equal(ipKey('203.0.113.9'), '203.0.113.9');
    assert.equal(ipKey('::ffff:203.0.113.9'), '203.0.113.9');
    assert.equal(ipKey('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), '2001:db8:1:2::/64');
    assert.equal(ipKey('2001:db8:1:2:1::1'), '2001:db8:1:2::/64');
    assert.equal(ipKey('2001:DB8:1:2::9'), ipKey('2001:db8:1:2:ffff::1'));
    assert.equal(ipKey('::1'), '0:0:0:0::/64');
    assert.notEqual(ipKey('2001:db8:1:3::1'), ipKey('2001:db8:1:2::1'));
  });

  it('a room has an absolute lifetime even when its players stay active', async () => {
    const h = await boot({ maxRoomMs: 30 * 60 * 1000 });
    const { host } = await pair(h);
    for (let i = 0; i < 3; i++) { h.clock.t += 9 * 60 * 1000; host.send({ t: 'ready', on: i % 2 === 0 }); await settle(h); h.duels.tick(); }
    assert.equal(h.duels.roomCount(), 1, '27 minutes of ready toggles, limit 30: still open');
    h.clock.t += 4 * 60 * 1000;
    h.duels.tick();
    assert.equal(h.duels.roomCount(), 0);
    assert.equal((await host.take('closed')).reason, 'idle');
  });

  it('allowedHosts must be bare host names', async () => {
    const http = createServer();
    assert.throws(() => attachDuels(http, { allowedHosts: ['play.example:4182'] }), /bare host names/);
    assert.throws(() => attachDuels(http, { allowedHosts: ['user@play.example'] }), /bare host names/);
    http.close();
  });

  it('limits connections, rooms and failed joins per remote address, and never reads X-Forwarded-For', async () => {
    const h = await boot({ perIp: { maxClients: 3, maxRooms: 2, failedJoins: { limit: 4, windowMs: 60_000 } }, maxStrikes: 99 });
    const spoof = { 'X-Forwarded-For': '203.0.113.9' };
    const a = await Client.connect(h, spoof);
    const b = await Client.connect(h, spoof);
    const c = await Client.connect(h, { 'X-Forwarded-For': '203.0.113.10' });
    await assert.rejects(Client.connect(h, { 'X-Forwarded-For': '203.0.113.11' }), (e: { status: number }) => e.status === 503);
    assert.equal(h.duels.clientCount(), 3);
    a.send({ t: 'create', name: 'A', look });
    b.send({ t: 'create', name: 'B', look });
    await a.take('room'); await b.take('room');
    c.send({ t: 'create', name: 'C', look });
    assert.equal((await c.take('error')).code, 'busy', 'a third room from the same address is refused');
    assert.equal(h.duels.roomCount(), 2);
    // failed joins add up across connections from the same address, then joins are refused for the window
    for (let i = 0; i < 4; i++) c.send({ t: 'join', code: 'ZZZZZZ', name: 'C', look });
    await settle(h);
    c.send({ t: 'join', code: 'ZZZZZZ', name: 'C', look });
    await settle(h);
    assert.ok(c.all('error').some(e => e.code === 'rate-limit' && /wrong codes/.test(e.text)));
    // a correct code is also refused while the address is blocked
    const code = (a.last('room') as Msg).code as string;
    c.send({ t: 'join', code, name: 'C', look });
    await settle(h);
    assert.equal((c.last('error') as Msg).code, 'rate-limit');
    assert.equal(c.count('room'), 0);
    h.clock.t += 60_001;
    c.send({ t: 'join', code, name: 'C', look });
    assert.equal((await c.take('room')).you, 'b');
  });

  it('a shared per-address frame budget bounds many connections from one address', async () => {
    const h = await boot({ perIp: { rate: { burst: 10, perSecond: 5 } }, rate: { burst: 1000, perSecond: 1000 } });
    const cs = [await Client.connect(h), await Client.connect(h), await Client.connect(h)];
    for (const c of cs) for (let i = 0; i < 10; i++) c.send({ t: 'ready', on: false });
    await settle(h);
    assert.ok(h.duels.stats().rateLimited >= 20, `limited ${h.duels.stats().rateLimited}`);
  });

  it('perIp:false turns the address bounds off (reverse-proxy deployments) and tracked addresses are forgotten', async () => {
    const off = await boot({ perIp: false });
    for (let i = 0; i < 20; i++) await Client.connect(off);
    assert.equal(off.duels.clientCount(), 20);
    assert.equal(off.duels.ipCount(), 0);
    const h = await boot();
    const c = await Client.connect(h);
    c.send({ t: 'ready', on: false });
    await settle(h);
    assert.equal(h.duels.ipCount(), 1);
    c.ws.terminate();
    await c.waitClose();
    h.clock.t += 120_000;
    h.duels.tick();
    assert.equal(h.duels.ipCount(), 0);
  });
});

describe('origin, host and upgrade checks', () => {
  it('accepts no Origin (non-browser) and the page own origin; refuses a foreign or opaque Origin; 404 on other paths', async () => {
    const h = await boot();
    await Client.connect(h);
    await Client.connect(h, { Origin: `http://127.0.0.1:${h.port}` });
    await assert.rejects(Client.connect(h, { Origin: 'http://evil.example' }), (e: { status: number }) => e.status === 403);
    await assert.rejects(Client.connect(h, { Origin: `http://127.0.0.1:${h.port + 1}` }), (e: { status: number }) => e.status === 403);
    await assert.rejects(Client.connect(h, { Origin: 'null' }), (e: { status: number }) => e.status === 403);
    await assert.rejects(Client.connect(h, {}, '/other'), (e: { status: number }) => e.status === 404);
    assert.equal(h.duels.clientCount(), 2);
  });

  it('DNS rebinding: a page on an attacker name that resolves to this server is refused (Host and Origin both the attacker name)', async () => {
    const h = await boot();
    await assert.rejects(Client.connect(h, { Host: `evil.example:${h.port}`, Origin: `http://evil.example:${h.port}` }), (e: { status: number }) => e.status === 403);
    await assert.rejects(Client.connect(h, { Host: 'evil.example' }), (e: { status: number }) => e.status === 403, 'a wrong Host without an Origin is refused too');
    await assert.rejects(Client.connect(h, { Host: `localhost.evil.example:${h.port}`, Origin: `http://localhost.evil.example:${h.port}` }), (e: { status: number }) => e.status === 403);
    assert.equal(h.duels.clientCount(), 0);
  });

  it('exact loopback names are allowed by default: localhost, 127.0.0.1 and [::1]', async () => {
    const h = await boot();
    for (const host of ['localhost', '127.0.0.1', '[::1]', 'LOCALHOST']) {
      await Client.connect(h, { Host: `${host}:${h.port}`, Origin: `http://${host}:${h.port}` });
    }
    assert.equal(h.duels.clientCount(), 4);
  });

  it('a deployment lists its own hosts explicitly, and the Origin must still match the Host', async () => {
    const h = await boot({ allowedHosts: ['play.example'] });
    await Client.connect(h, { Host: 'play.example', Origin: 'https://play.example' });
    await assert.rejects(Client.connect(h, { Host: 'play.example', Origin: 'https://other.example' }), (e: { status: number }) => e.status === 403);
    await assert.rejects(Client.connect(h, { Host: `127.0.0.1:${h.port}` }), (e: { status: number }) => e.status === 403, 'loopback is no longer listed');
  });

  it('extra allowed origins are exact matches only (and the Host must still be allowed)', async () => {
    const h = await boot({ allowedOrigins: ['https://play.example'] });
    await Client.connect(h, { Origin: 'https://play.example' });
    await assert.rejects(Client.connect(h, { Origin: 'https://play.example.evil' }), (e: { status: number }) => e.status === 403);
    await assert.rejects(Client.connect(h, { Host: 'evil.example', Origin: 'https://play.example' }), (e: { status: number }) => e.status === 403);
  });

  it('bounds rooms and clients', async () => {
    const h = await boot({ maxRooms: 2, maxClients: 4 });
    const cs = [await Client.connect(h), await Client.connect(h), await Client.connect(h)];
    for (const c of cs.slice(0, 2)) c.send({ t: 'create', name: 'Ada', look });
    await (cs[0] as Client).take('room');
    await (cs[1] as Client).take('room');
    (cs[2] as Client).send({ t: 'create', name: 'Cy', look });
    assert.equal(((await (cs[2] as Client).take('error')).code), 'busy');
    assert.equal(h.duels.roomCount(), 2);
    await Client.connect(h);
    await assert.rejects(Client.connect(h), (e: { status: number }) => e.status === 503);
  });
});

// ================================================================== gameplay

describe('a real duel on the shared engine', () => {
  it('snapshots carry the player view; the opponent view hides hand, typed text and curse answers', async () => {
    const h = await startDuel(await boot());
    const sa = await snapOf(h.a.h, h.a);
    const sb = await snapOf(h.a.h, h.b);
    assert.equal(sa.you, 'a');
    assert.equal(sb.you, 'b');
    assert.equal(sa.me.spirit, 100);
    assert.equal(sa.foe.spirit, 100);
    assert.equal(sa.me.hand.length, 3);
    assert.notDeepEqual(sa.me.hand.map(c => c.id), sb.me.hand.map(c => c.id), 'each side gets its own hand');
    assert.equal('hand' in sa.foe, false);
    assert.equal(sa.foe.task, null);
    await choose(h.a.h, h.a, 1);
    await typeText(h.a.h, h.a, ((await snapOf(h.a.h, h.a)).me.task as { text: string }).text.slice(0, 2));
    const view = await snapOf(h.a.h, h.b);
    assert.ok(view.foe.task);
    assert.deepEqual(Object.keys(view.foe.task as object).sort(), ['cardId', 'kind', 'length', 'name', 'stars', 'typedCount']);
    assert.equal((view.foe.task as { typedCount: number }).typedCount, 2);
    assert.equal(view.me.task, null);
    const text = JSON.stringify(view.foe);
    assert.equal(text.includes('typed"'), false);
    assert.equal(text.includes('wrong'), false);
  });

  it('a cast is a packet: nothing changes on the rival until it lands, then the server applies real damage', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    const card = await castCard(h, a, weakest);
    let s = await snapOf(h, b);
    assert.equal(s.me.spirit, 100, 'not instant');
    const pkt = s.lane.find(p => p.from === 'a');
    assert.ok(pkt, 'the packet is in the lane');
    assert.equal(pkt?.damage, card.power);
    assert.ok((pkt as { pos: number }).pos < 0.5);
    await pump(h, 1000, a, b);
    s = await snapOf(h, b);
    assert.equal(s.me.spirit, 100, 'still flying after one second');
    const [sa, sb] = await pump(h, 2000, a, b);
    assert.equal((sb as Snapshot).me.spirit, 100 - card.power);
    assert.equal((sa as Snapshot).foe.spirit, 100 - card.power);
    assert.ok((sb as Snapshot).events.some(e => e.kind === 'impact' && e.target === 'b'));
  });

  it('a wrong key costs the typist real Spirit and charges the opponent Soulfire; Backspace repairs without refund', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    await choose(h, a, 1);
    const task = ((await snapOf(h, a)).me.task as { text: string });
    const wrongKey = task.text[0] === '#' ? '%' : '#';
    await press(h, a, wrongKey);
    await press(h, a, wrongKey);
    const [sa, sb] = await pump(h, 0, a, b);
    assert.equal((sa as Snapshot).me.spirit, 96, 'typoDamage 2 each');
    assert.equal((sa as Snapshot).me.task?.wrong, wrongKey + wrongKey);
    assert.equal((sa as Snapshot).me.ledger.mistakes, 2);
    assert.equal((sb as Snapshot).foe.spirit, 96, 'the opponent sees the real Spirit');
    assert.equal((sb as Snapshot).me.charge, BALANCE.duelAssistCharge * 2, 'the opponent gains Soulfire from the typos');
    assert.equal((sb as Snapshot).me.spirit, 100);
    await press(h, a, 'Backspace');
    await press(h, a, 'Backspace');
    const s = await snapOf(h, a);
    assert.equal(s.me.task?.wrong, '');
    assert.equal(s.me.spirit, 96);
    const forb = JSON.stringify((await snapOf(h, b)).events);
    assert.equal(forb.includes('Wrong key'), false, 'the opponent is not told which key');
    assert.ok(forb.includes('East Wayfarer mistyped.'));
    assert.ok(s.events.some(e => e.text.includes(`Wrong key "${wrongKey}"`)));
  });

  it('v7: the public pace is zero before input, then the derived recent WPM for both actors (no key log or typed text)', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    const [s0a, s0b] = await pump(h, 1500, a, b);
    assert.deepEqual([(s0a as Snapshot).me.pace?.wpm, (s0a as Snapshot).foe.pace?.wpm, (s0b as Snapshot).me.pace?.keys], [0, 0, 0]);
    await choose(h, a, 1);
    const task = ((await snapOf(h, a)).me.task as { text: string });
    await typeText(h, a, task.text.slice(0, 10), 200);
    const [sa, sb] = await pump(h, 50, a, b);
    const mine = (sa as Snapshot).me.pace;
    assert.ok(mine && mine.keys === 10 && mine.wpm > 0, JSON.stringify(mine));
    assert.deepEqual((sb as Snapshot).foe.pace, mine, 'the opponent sees the same aggregate');
    assert.equal((sb as Snapshot).me.pace?.wpm, 0, 'the idle player stays at zero');
    assert.deepEqual(Object.keys(mine).sort(), ['accuracy', 'keys', 'spanSeconds', 'wpm']);
  });

  it('typing the card correctly keeps accuracy at 100 and unrelated keys are ignored by the engine', async () => {
    const h = await boot();
    const { a } = await startDuel(h);
    await press(h, a, 'x'); // not choosing yet: ignored
    a.intent('ultimate');
    await settle(h);
    const s = await snapOf(h, a);
    assert.equal(s.me.spirit, 100);
    assert.equal(s.me.ledger.attempts, 0);
    assert.equal(s.phase, 'playing');
    assert.ok(h.duels.stats().intentsIgnoredByEngine >= 2);
  });

  it('simultaneous casts clash in mid-air and the stronger packet carries the difference (strength clash)', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    const [sa0, sb0] = await pump(h, 0, a, b);
    const pa = (sa0 as Snapshot).me.hand[strongest((sa0 as Snapshot).me.hand) - 1] as CardView;
    const pb = (sb0 as Snapshot).me.hand[weakest((sb0 as Snapshot).me.hand) - 1] as CardView;
    await choose(h, a, strongest((sa0 as Snapshot).me.hand));
    await choose(h, b, weakest((sb0 as Snapshot).me.hand));
    const ta = ((await snapOf(h, a)).me.task as { text: string }).text;
    const tb = ((await snapOf(h, b)).me.task as { text: string }).text;
    // Interleave the two typists so both packets launch about together.
    for (let i = 0; i < Math.max(ta.length, tb.length); i++) {
      if (i < ta.length) await press(h, a, ta[i] as string, 25);
      if (i < tb.length) await press(h, b, tb[i] as string, 25);
    }
    let s = await snapOf(h, a);
    assert.equal(s.lane.length, 2, 'both packets are in the lane');
    assert.ok(s.lane.some(p => p.from === 'a') && s.lane.some(p => p.from === 'b'));
    assert.equal(s.me.spirit, 100);
    assert.equal(s.foe.spirit, 100);
    let sawCounter = false;
    for (let i = 0; i < 12; i++) { s = (await pump(h, 250, a, b))[0] as Snapshot; if (s.events.some(e => e.kind === 'counter')) sawCounter = true; }
    assert.ok(sawCounter, 'a counter event was reported');
    const diff = pa.power - pb.power;
    assert.ok(diff > 0, 'test hand has a strictly stronger card');
    assert.equal(s.foe.spirit, 100 - diff, 'only the difference lands, on the weaker caster');
    assert.equal(s.me.spirit, 100);
    assert.equal(s.lane.length, 0);
  });

  it('a defender breaks a curse by typing the answer shown in their own snapshot; the attacker never sees it', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    let curse: Snapshot['me']['curse'] = null;
    let casts = 0;
    for (; casts < 3; casts++) { await castCard(h, a, weakest); await pump(h, 300, a, b); }
    // third cast launched an ink curse from side a
    let s = await snapOf(h, a);
    assert.ok(s.lane.some(p => p.kind === 'curse' && p.from === 'a'), 'a curse packet is flying');
    for (let i = 0; i < 20 && !curse; i++) { s = (await pump(h, 250, a, b))[1] as Snapshot; curse = s.me.curse; }
    assert.ok(curse, 'the curse reached side b');
    assert.equal(curse?.kind, 'ink');
    assert.equal(curse?.phase, 'telegraph');
    const foeView = ((await snapOf(h, a)).foe.curse) as object;
    assert.deepEqual(Object.keys(foeView).sort(), ['kind', 'phase']);
    s = (await pump(h, 1100, a, b))[1] as Snapshot;
    assert.equal(s.me.curse?.phase, 'active');
    await typeText(h, b, (s.me.curse as { target: string }).target);
    s = await snapOf(h, b);
    assert.equal(s.me.curse, null);
    assert.ok(s.events.some(e => e.kind === 'curse-broken'));
    assert.equal(s.me.charge, 20, 'breaking a curse charges Soulfire');
  });

  it('an unanswered curse costs real Spirit when its timer runs out', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    for (let i = 0; i < 3; i++) await castCard(h, a, weakest);
    let sb = (await pump(h, 2900, a, b))[1] as Snapshot;
    for (let i = 0; i < 6 && !sb.me.curse; i++) sb = (await pump(h, 500, a, b))[1] as Snapshot;
    assert.ok(sb.me.curse, 'the curse arrived');
    const before = sb.me.spirit;
    // The curse needs 1 s of telegraph and 9 s of defence. Nobody answers.
    for (let i = 0; i < 3; i++) sb = (await pump(h, 4000, a, b))[1] as Snapshot;
    assert.equal(sb.me.curse, null);
    assert.equal(sb.me.spirit, before - 8, 'curseFail is 8 in a duel');
    assert.ok(sb.events.some(e => e.kind === 'curse-failed'));
  });

  it('the fourth cast sends a word jinx; it rewrites the unfinished word of the defender', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    for (let i = 0; i < 3; i++) await castCard(h, a, weakest);
    // The third cast sent a curse. b lets it arrive and answers it, then the 3 s grace after a curse runs out.
    let sb = (await pump(h, 2900, a, b))[1] as Snapshot;
    for (let i = 0; i < 6 && !sb.me.curse; i++) sb = (await pump(h, 500, a, b))[1] as Snapshot;
    sb = (await pump(h, 1100, a, b))[1] as Snapshot;
    assert.equal(sb.me.curse?.phase, 'active');
    await typeText(h, b, (sb.me.curse as { target: string }).target);
    await pump(h, 3500, a, b);
    assert.equal((await snapOf(h, b)).me.curse, null);
    await castCard(h, a, weakest); // completed cast 4
    let sa = await snapOf(h, a);
    assert.ok(sa.lane.some(p => p.kind === 'jinx' && p.from === 'a'), 'a jinx packet was launched by the fourth cast');
    await pump(h, 3000, a, b);
    // b starts a card: the queued jinx telegraphs for a second, then rewrites the unfinished word.
    sb = await snapOf(h, b);
    assert.equal(sb.me.stage, 'choose');
    await choose(h, b, strongest(sb.me.hand));
    sb = await snapOf(h, b);
    assert.ok(sb.me.jinx, 'the jinx telegraphs for the defender');
    assert.ok(sb.me.jinx?.original && sb.me.jinx?.replacement);
    assert.equal(sb.foe.jinx, false);
    const before = (sb.me.task as { text: string }).text;
    sa = await snapOf(h, a);
    assert.equal(sa.foe.jinx, true, 'the attacker sees that a jinx is working');
    b.intent('key', { key: before[0] as string });
    await settle(h);
    assert.equal((await snapOf(h, b)).me.task?.typed, '', 'typing is stopped while the jinx telegraphs');
    sb = (await pump(h, 1100, a, b))[1] as Snapshot;
    assert.ok(sb.me.jinxNote, 'the jinx was applied');
    assert.notEqual((sb.me.task as { text: string }).text, before);
    assert.ok(sb.events.some(e => e.kind === 'jinx-applied'));
  });

  it('assisted Soulfire: a typist who keeps erring fills the rival Ultimate; the rival casts it, clears the lane and lands 25', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    await choose(h, b, strongest((await snapOf(h, b)).me.hand));
    const wrong = '#';
    for (let i = 0; i < 25; i++) {
      await press(h, b, wrong, 60);
      await press(h, b, 'Backspace', 60);
    }
    let [sa, sb] = await pump(h, 0, a, b) as [Snapshot, Snapshot];
    assert.equal(sa.me.charge, 100);
    assert.equal(sb.me.spirit, 50);
    // side b has a flying card too, so the Soulfire has something to clear
    assert.equal(sb.me.task?.kind, 'cast');
    await typeText(h, b, (sb.me.task as { text: string }).text);
    a.intent('ultimate');
    await settle(h);
    [sa, sb] = await pump(h, 0, a, b) as [Snapshot, Snapshot];
    assert.equal(sa.phase, 'cutin');
    assert.equal(sa.cutin?.side, 'a');
    assert.equal(sa.me.charge, 0);
    assert.equal(sa.lane.filter(p => p.from === 'b').length, 1);
    // The cut-in lasts BALANCE.ultimate.cutinSeconds (v4: 3.0 s, matched to the ultimate clip). The server advances in
    // maxDtPerCall chunks, so one pump of that length is exact. The world stays frozen until just before the end.
    const cutinMs = BALANCE.ultimate.cutinSeconds * 1000;
    [sa, sb] = await pump(h, cutinMs - 100, a, b) as [Snapshot, Snapshot];
    assert.equal(sa.phase, 'cutin', 'still in the cut-in 0.1 s before its end');
    assert.equal(sa.lane.filter(p => p.from === 'b').length, 1, 'nothing moves or is cleared during the cut-in');
    assert.equal(sb.me.spirit, 50);
    [sa, sb] = await pump(h, 200, a, b) as [Snapshot, Snapshot];
    assert.equal(sa.phase, 'playing');
    assert.equal(sa.lane.filter(p => p.from === 'b').length, 0, 'the incoming spell was cleared');
    assert.equal(sa.lane.filter(p => p.kind === 'ultimate').length, 1);
    assert.equal(sb.me.spirit, 50, 'not instant');
    [sa, sb] = await pump(h, 3000, a, b) as [Snapshot, Snapshot];
    assert.equal(sb.me.spirit, 25);
    assert.ok(sb.events.some(e => e.kind === 'ultimate'));
    assert.equal(sa.foe.spirit, 25);
  });

  it('v6: a choice reaches both players as a public prepare event with the spell name, and nothing private', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    await choose(h, b, 1);
    const [sa, sb] = await pump(h, 0, a, b) as [Snapshot, Snapshot];
    const name = (sb.me.task as { name: string } | null)?.name;
    assert.ok(name);
    for (const s of [sa, sb]) {
      const prep = s.events.filter(e => e.kind === 'prepare').at(-1);
      assert.ok(prep, 'prepare event present');
      assert.equal(prep.side, sb.you, 'sent with the server side of the caster (each client flips it to its own view)');
      assert.equal(prep.spell, name);
      assert.deepEqual(Object.keys(prep).sort(), ['at', 'id', 'kind', 'side', 'spell', 'target', 'text'], 'only public fields');
    }
  });

  it('client input cannot fake a Soulfire, a seal or Spirit: the intent is ignored by the engine', async () => {
    const h = await boot();
    const { a } = await startDuel(h);
    a.intent('ultimate');
    a.intent('confirm');
    a.intent('peek');
    await settle(h);
    const s = await snapOf(h, a);
    assert.equal(s.phase, 'playing');
    assert.equal(s.me.charge, 0);
    assert.equal(s.cutin, null);
  });

  it('plays to a finish: ward break, final seal, arrival with 94% accuracy, result for both players, then late actions are ignored', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    let s = await snapOf(h, a);
    for (let guard = 0; guard < 30 && s.me.stage !== 'final'; guard++) {
      if (s.me.stage === 'choose') await castCard(h, a, strongest);
      // b answers whatever lands on it so the duel is not decided by b timing out
      const [sa, sb] = await pump(h, 3000, a, b) as [Snapshot, Snapshot];
      s = sa;
      if (sb.me.curse) { await pump(h, 1100, a, b); const c = (await snapOf(h, b)).me.curse; if (c?.phase === 'active') { if (c.kind === 'ink' || c.kind === 'mirror') await typeText(h, b, c.target); else if (c.kind === 'bones' || c.kind === 'storm') for (const k of c.keys) await press(h, b, k); else for (const n of c.names) await typeText(h, b, n); } }
      s = await snapOf(h, a);
    }
    assert.equal(s.foe.wardBroken, true, 'the rival ward broke through real damage');
    assert.equal(s.foe.spirit, 0);
    assert.equal(s.me.stage, 'final');
    assert.equal(s.me.task?.kind, 'final');
    assert.equal(s.me.task?.text, chapterById('devil').finalSeal);
    assert.equal(s.me.accuracy, 100);
    await typeText(h, a, (s.me.task as { text: string }).text);
    s = await snapOf(h, a);
    // v3 (V3-BAT-01): a LIVING caster keeps a normal hand while its own seal flies. The seal is in the lane, the
    // stage is choose with a full fresh hand (the duel lockout applies only to a side whose OWN ward is broken).
    assert.equal(s.me.stage, 'choose');
    assert.equal(s.me.hand.length, 3, 'a fresh three-card hand while the seal flies');
    assert.ok(s.lane.some(p => p.finisher && p.from === 'a'), 'the seal is in flight');
    assert.equal(a.count('end'), 0, 'the seal has not arrived yet');
    await pump(h, 3000, a, b);
    const endA = await a.take('end');
    const endB = await b.take('end');
    assert.equal(endA.winner, 'a');
    assert.equal(endB.winner, 'a');
    assert.equal(endA.reason, 'seal');
    assert.equal(endA.you, 'a');
    assert.equal(endB.you, 'b');
    assert.ok(endA.stats.a.accuracy >= 94);
    assert.ok(endA.seconds > 5);
    assert.ok(/final seal/.test(endA.text));
    const phaseRoom = (await a.take('room'));
    assert.equal(phaseRoom.phase, 'ended');
    // late actions are ignored: no error, no new snapshots, nothing retained
    const snaps = a.count('snap');
    const errs = a.count('error');
    a.intent('key', { key: 'a' });
    b.intent('choose', { n: 1 });
    b.intent('ultimate');
    await settle(h);
    h.duels.tick();
    await sleep(20);
    assert.equal(a.count('snap'), snaps);
    assert.equal(a.count('error'), errs);
    assert.equal(h.duels.stats().lateIgnored, 3);
    assert.equal(h.duels.stats().matchesFinished, 1);
    assert.equal(JSON.parse(h.duels.inspect())[0].battle, null, 'no per-match typed text is retained after the match');
  });

  it('rematch: both ready again starts a fresh match with full Spirit; one ready does not', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    // end the match quickly: b leaves is not a rematch, so finish by seal using shortcuts available to a legitimate client: not possible fast.
    // Instead use a forced timeout path: expire is not a rematch either. So play the finish again.
    let s = await snapOf(h, a);
    for (let guard = 0; guard < 30 && s.me.stage !== 'final'; guard++) {
      if (s.me.stage === 'choose') await castCard(h, a, strongest);
      s = (await pump(h, 3000, a, b))[0] as Snapshot;
    }
    await typeText(h, a, (s.me.task as { text: string }).text);
    await pump(h, 3000, a, b);
    await a.take('end');
    a.send({ t: 'ready', on: true });
    await settle(h);
    assert.equal(h.duels.stats().matchesStarted, 1);
    b.send({ t: 'ready', on: true });
    await settle(h);
    assert.equal(h.duels.stats().matchesStarted, 2);
    assert.equal(a.count('start'), 2);
    const [sa] = await pump(h, COUNTDOWN, a, b);
    assert.equal((sa as Snapshot).me.spirit, 100);
    assert.equal((sa as Snapshot).foe.spirit, 100);
    assert.equal((sa as Snapshot).time < 0.1, true);
  });

  it('the match never pauses: engine time advances with no input and there is no pause message', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    const t0 = (await snapOf(h, a)).time;
    const [s] = await pump(h, 4000, a, b);
    assert.ok(Math.abs((s as Snapshot).time - t0 - 4) < 0.01);
    a.send({ t: 'pause' });
    assert.equal((await a.take('error')).code, 'unknown-type');
  });

  it('a stalled server clock cannot fast-forward the match beyond the catch-up cap', async () => {
    const h = await boot({ maxCatchUpSeconds: 5 });
    const { a, b } = await startDuel(h);
    const t0 = (await snapOf(h, a)).time;
    const [s] = await pump(h, 60_000, a, b);
    assert.ok((s as Snapshot).time - t0 <= 5.01);
  });

  it('same seed and same intents give the same hands, events and result (deterministic)', async () => {
    const run = async () => {
      const h = await boot({ seed: () => 99 });
      const { a, b } = await startDuel(h);
      const sa = await snapOf(h, a);
      await castCard(h, a, weakest);
      const [x] = await pump(h, 3000, a, b);
      const out = { hand: sa.me.hand.map(c => c.id), foe: (x as Snapshot).foe.spirit, events: (x as Snapshot).events.map(e => e.text) };
      await h.close();
      return out;
    };
    assert.deepEqual(await run(), await run());
  });
});


describe('broken ward lockout (engine contract: canLaunchOrdinary)', () => {
  it('a side whose ward is broken cannot launch ordinary spells or Soulfire, threats stay, and the final seal still resolves', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    // A casts cheap cards until its Soulfire is full (12 per attack cast, 10 per ward). B defends every curse.
    let sa = await snapOf(h, a);
    for (let i = 0; i < 16 && sa.me.charge < 100; i++) {
      if (sa.me.stage === 'choose') { await castCard(h, a, weakest); await finishTask(h, a); }
      await pump(h, 2900, a, b);
      await defend(h, b);
      sa = await snapOf(h, a);
    }
    assert.equal(sa.me.charge, 100, 'A holds a full Soulfire');
    assert.equal(sa.me.wardBroken, false);
    await pump(h, 4000, a, b);
    // B now breaks A's ward with its strongest cards; A stays idle.
    let sb = await snapOf(h, b);
    for (let i = 0; i < 20 && !sa.me.wardBroken; i++) {
      if (sb.me.stage === 'choose') { await castCard(h, b, strongest); await finishTask(h, b); }
      [sa, sb] = await pump(h, 3000, a, b) as [Snapshot, Snapshot];
    }
    assert.equal(sa.me.wardBroken, true, 'A ward broke through real damage');
    assert.equal(sa.me.spirit, 0);
    assert.equal(sa.me.stage, 'done', 'a broken duel side waits');
    assert.deepEqual(sa.me.hand, []);
    assert.equal(sa.me.task, null);
    assert.equal(sa.me.charge, 100, 'the unused Soulfire is kept but locked');
    assert.equal(sb.foe.wardBroken, true);
    // A can still defend a curse that is already on it: that is the one thing a broken side may do.
    for (let i = 0; i < 3; i++) { await defend(h, a); await pump(h, 1500, a, b); }
    sa = await snapOf(h, a);
    assert.equal(sa.me.curse, null, 'no curse is left on A');
    // A tries everything through the real protocol. The engine ignores all of it.
    const stats0 = h.duels.stats();
    a.intent('choose', { n: 1 }); a.intent('choose', { n: 2 }); a.intent('choose', { n: 3 });
    for (const k of 'wraith ') a.intent('key', { key: k });
    a.intent('ultimate'); a.intent('peek'); a.intent('confirm');
    await settle(h);
    const stats1 = h.duels.stats();
    assert.equal(stats1.intentsAccepted, stats0.intentsAccepted, 'no intent changed the match');
    assert.ok(stats1.intentsIgnoredByEngine - stats0.intentsIgnoredByEngine === 13, "3 choices, 7 keys, Soulfire, peek and confirm");
    [sa, sb] = await pump(h, 0, a, b) as [Snapshot, Snapshot];
    assert.equal(sa.phase, 'playing', 'no Soulfire cut-in');
    assert.equal(sa.cutin, null);
    assert.equal(sa.me.stage, 'done');
    assert.equal(sa.me.charge, 100);
    assert.equal(sa.lane.filter(p => p.from === 'a').length, 0, 'A launched nothing');
    assert.equal(sa.events.some(e => e.kind === 'ultimate' && e.side === 'a'), false);
    // B's final seal is open and still resolves. A may keep defending curses.
    assert.equal(sb.me.stage === 'final' || sb.me.stage === 'cast' || sb.me.stage === 'choose', true);
    for (let i = 0; i < 6 && sb.me.stage !== 'final'; i++) { await finishTask(h, b); [sa, sb] = await pump(h, 1000, a, b) as [Snapshot, Snapshot]; }
    assert.equal(sb.me.stage, 'final');
    await finishTask(h, b);
    // A's earlier curse and jinx packets (if any) may still counter the seal; the winner recasts until it lands clean.
    let end: Msg | null = null;
    for (let i = 0; i < 8 && !end; i++) {
      await pump(h, 3000, a, b);
      if (b.count('end') > 0) { end = b.last('end') as Msg; break; }
      const s = await snapOf(h, b);
      if (s.me.stage === 'final') await finishTask(h, b);
    }
    assert.ok(end, 'the match ended by the final seal');
    assert.equal(end?.winner, 'b');
    assert.equal(end?.reason, 'seal');
    assert.ok((end as Msg).stats.b.accuracy >= 94);
    assert.equal(a.last('end')?.winner, 'b');
    const final = a.all('snap').at(-1) as unknown as Snapshot;
    assert.equal(final.lane.filter(p => p.from === 'a' && p.kind === 'damage' && !p.finisher).length, 0);
  });
});

// ================================================================== disconnect, expiry, privacy, cleanup

describe('leaving, disconnecting and expiry', () => {
  it('a disconnect during the match ends it with a clear result for the other player; no reconnect', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    b.ws.terminate();
    const end = await a.take('end');
    assert.equal(end.reason, 'opponent-left');
    assert.equal(end.winner, 'a');
    assert.equal(end.you, 'a');
    assert.match(end.text, /left or disconnected/);
    assert.equal(h.duels.roomCount(), 0);
    a.intent('key', { key: 'x' });
    assert.equal((await a.take('error')).code, 'no-room');
    // a reconnecting socket has no room and cannot rejoin the old match
    const b2 = await Client.connect(h);
    b2.intent('key', { key: 'x' });
    assert.equal((await b2.take('error')).code, 'no-room');
  });

  it('leave during the countdown ends it for the other player', async () => {
    const h = await boot();
    const { host, guest } = await pair(h);
    host.send({ t: 'ready', on: true });
    guest.send({ t: 'ready', on: true });
    await host.take('start');
    guest.send({ t: 'leave' });
    const end = await host.take('end');
    assert.equal(end.reason, 'opponent-left');
    assert.equal(h.duels.roomCount(), 0);
  });

  it('leave after a finished match closes the room for the other player', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    let s = await snapOf(h, a);
    for (let guard = 0; guard < 30 && s.me.stage !== 'final'; guard++) {
      if (s.me.stage === 'choose') await castCard(h, a, strongest);
      s = (await pump(h, 3000, a, b))[0] as Snapshot;
    }
    await typeText(h, a, (s.me.task as { text: string }).text);
    await pump(h, 3000, a, b);
    await b.take('end');
    a.send({ t: 'leave' });
    assert.equal((await b.take('closed')).reason, 'opponent-left');
    assert.equal(h.duels.roomCount(), 0);
  });

  it('an idle lobby expires after 10 minutes and its sockets are closed', async () => {
    const h = await boot();
    const { host, guest } = await pair(h);
    h.clock.t += 10 * 60 * 1000 - 1;
    h.duels.tick();
    assert.equal(h.duels.roomCount(), 1);
    h.clock.t += 1;
    h.duels.tick();
    assert.equal(h.duels.roomCount(), 0);
    assert.equal((await host.take('closed')).reason, 'idle');
    assert.equal(await host.waitClose(), 1000);
    assert.equal(await guest.waitClose(), 1000);
  });

  it('activity keeps a room alive; a match with no input for 10 minutes ends with an idle result and no winner', async () => {
    const h = await boot();
    const { a, b } = await startDuel(h);
    for (let i = 0; i < 4; i++) { await pump(h, 9 * 60 * 1000, a, b); a.intent('choose', { n: 1 }); await settle(h); a.intent('key', { key: 'a' }); await settle(h); }
    assert.equal(h.duels.roomCount(), 1);
    h.clock.t += 10 * 60 * 1000;
    h.duels.tick();
    const end = await a.take('end');
    assert.equal(end.reason, 'idle');
    assert.equal(end.winner, null);
    assert.equal(h.duels.roomCount(), 0);
    assert.equal(await b.waitClose(), 1000);
  });

  it('heartbeat drops a connection that stops answering pings, which ends the match for the other player', async () => {
    const h = await boot({ heartbeatMs: 1000, countdownMs: 100 });
    const a = await Client.connect(h);
    const b = await Client.connect(h, {}, '/ws', false); // never answers pings
    a.send({ t: 'create', name: 'Ada', look });
    const { code } = await a.take('room');
    b.send({ t: 'join', code, name: 'Bo', look });
    await b.take('room');
    a.send({ t: 'ready', on: true });
    b.send({ t: 'ready', on: true });
    await a.take('start');
    await pump(h, 100, a, b);
    for (let i = 0; i < 5; i++) {
      h.clock.t += 1000;
      h.duels.tick();
      await sleep(40); // the answering client's pong arrives and refreshes its timestamp
    }
    const end = await a.take('end');
    assert.equal(end.reason, 'opponent-left');
    assert.equal(h.duels.roomCount(), 0);
    assert.equal(await b.waitClose(), 1006);
  });
});

describe('privacy', () => {
  it('lobby payloads hold only name and appearance enums; profile text is rejected and never echoed', async () => {
    const h = await boot();
    const c = await Client.connect(h);
    c.send({ t: 'create', name: 'Ada', look, pronouns: 'she/her', bio: 'My secret bio' });
    assert.equal((await c.take('error')).code, 'bad-field');
    c.send({ t: 'create', name: 'Ada', look });
    await c.take('room');
    const wire = JSON.stringify(c.msgs);
    assert.equal(/pronoun|she\/her|secret bio|"bio"/.test(wire), false);
  });

  it('no match frame to either player contains profile fields, seeds or the other side hand; nothing typed remains after the room closes', async () => {
    const h = await boot({ seed: () => 123456 });
    const { a, b } = await startDuel(h);
    await castCard(h, a, weakest);
    await pump(h, 3000, a, b);
    const wireA = JSON.stringify(a.msgs);
    const wireB = JSON.stringify(b.msgs);
    for (const wire of [wireA, wireB]) {
      assert.equal(/pronoun|"bio"|voice|123456|"seed"/i.test(wire), false);
    }
    // b never sees a's hand and a never sees b's hand
    const handA = (a.last('snap') as unknown as Snapshot).me.hand.map(c => c.id);
    const handB = (b.last('snap') as unknown as Snapshot).me.hand.map(c => c.id);
    const bSeesA = (b.all('snap') as unknown as Snapshot[]).some(s => JSON.stringify(s.foe).includes('hand'));
    assert.equal(bSeesA, false);
    assert.ok(handA.length === 3 && handB.length === 3);
    assert.ok(h.duels.inspect().includes('"spirit"'), 'while the match lives, the server holds its state');
    a.send({ t: 'leave' });
    await settle(h);
    assert.equal(h.duels.inspect(), '[]');
    assert.equal(h.duels.roomCount(), 0);
  });
});

describe('cleanup', () => {
  it('close() empties rooms and clients, closes sockets, removes the upgrade handler and stops the timer', async () => {
    const h = await boot({ tickMs: 5 });
    const { a, b } = await pair(h).then(p => ({ a: p.host, b: p.guest }));
    assert.equal(h.http.listenerCount('upgrade'), 1);
    await h.duels.close();
    assert.equal(h.duels.roomCount(), 0);
    assert.equal(h.duels.clientCount(), 0);
    assert.equal(h.http.listenerCount('upgrade'), 0);
    assert.equal((await a.take('closed')).reason, 'server-closing');
    assert.equal((await b.take('closed')).reason, 'server-closing');
    await a.waitClose();
    await b.waitClose();
    await assert.rejects(Client.connect(h), Error);
    await h.close();
  });

  it('with the real timer the server ticks by itself at about 20 Hz and a closed server stays silent', async () => {
    const h = await boot({ now: undefined, tickMs: 50, countdownMs: 60 });
    const a = await Client.connect(h);
    const b = await Client.connect(h);
    a.send({ t: 'create', name: 'Ada', look });
    const { code } = await a.take('room');
    b.send({ t: 'join', code, name: 'Bo', look });
    await b.take('room');
    a.send({ t: 'ready', on: true });
    b.send({ t: 'ready', on: true });
    await a.take('start');
    await sleep(900);
    const n = a.count('snap');
    assert.ok(n >= 8 && n <= 22, `snapshots in ~0.8 s of play: ${n}`);
    await h.duels.close();
    const after = a.count('snap');
    await sleep(150);
    assert.equal(a.count('snap'), after);
  });
});
