// Private two-human duels over WebSocket. The server owns the match: it runs the shared engine (duelConfig,
// both sides human), assigns sides, seeds, timing and results, and applies client intents in arrival order.
// Clients cannot send state, damage, sides or events. Typed text lives only in the room's battle object and is
// dropped when the match ends. Nothing is logged or written to disk.
import { randomInt } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, WebSocket } from 'ws';
import type { RawData } from 'ws';
import { accuracyOf, apply, createBattle, effectivePace, step, wpmOf } from '../src/shared/engine/battle.ts';
import { DUEL_SEAT_NAME, FIXED_HERO } from '../src/app/hero.ts';
import { BALANCE } from '../src/shared/engine/balance.ts';
import { duelConfig } from '../src/shared/engine/modes.ts';
import type { Battle, Intent, SideState } from '../src/shared/engine/types.ts';
import { MAX_FRAME_BYTES, PROTOCOL_VERSION, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, WS_PATH, encode, parseClientFrame, projectLook } from '../src/shared/protocol.ts';
import type {
  ClientMessage, EndReason, ErrorCode, EventView, FoeView, Look, PlayerStats, PlayerView, RoomPhase, SelfView, ServerMessage, Side, Snapshot,
} from '../src/shared/protocol.ts';

/**
 * v7: both seats are the one fixed hero. The server ignores the client's name and look (an old or modified client
 * cannot set them): the host is "East Wayfarer", the guest "West Wayfarer", and both looks are the fixed Ember hero.
 */
// v7 batch 4 fix: parseLook rejects the extra profile fields of FIXED_HERO (name, pronouns, bio, voice), so the old
// `parseLook(FIXED_HERO) as Look` was null and every room sent look:null (the client crashed). Project the look keys,
// validate strictly, and refuse to start without a valid hero look (never a silent null).
const HERO_LOOK: Look = (() => {
  const l = projectLook(FIXED_HERO as unknown as Record<string, unknown>);
  if (!l) throw new Error('FIXED_HERO has no valid wire look');
  return Object.freeze(l) as Look;
})();
const SEAT = { a: DUEL_SEAT_NAME.host, b: DUEL_SEAT_NAME.guest } as const;

/** v7: the public pace aggregate (no key log, no words): effectivePace over the last 10 s of battle time. */
function paceOf(b: Battle, side: Side): { wpm: number; accuracy: number; spanSeconds: number; keys: number } {
  const p = effectivePace(b, side);
  return { wpm: Math.round(p.wpm * 10) / 10, accuracy: Math.round(p.accuracy * 10) / 10, spanSeconds: Math.round(p.spanSeconds * 10) / 10, keys: p.keys };
}

export interface DuelOptions {
  /** Upgrade path. Default `/ws`. Other upgrade paths get 404. */
  path?: string;
  /** Monotonic clock in milliseconds. Tests inject a fake one. Default `performance.now`. */
  now?: () => number;
  /** Snapshot and timer interval. 0 disables the interval (call `tick()` yourself). Default 50 ms (20 Hz). */
  tickMs?: number;
  /** Time between both players ready and the first playable moment. Default 3000 ms. */
  countdownMs?: number;
  /** Room expires after this long without a valid frame from either player. Default 10 minutes. */
  idleMs?: number;
  /** Absolute room lifetime, whatever the activity. Default 2 hours. */
  maxRoomMs?: number;
  maxRooms?: number;
  maxClients?: number;
  /** Token bucket per connection, applied to every frame. Default burst 40, 30 frames per second (design maximum). */
  rate?: { burst: number; perSecond: number };
  /**
   * Host names (no port) the server answers to. Default: exact loopback names `localhost`, `127.0.0.1`, `[::1]`.
   * A request whose Host header is not listed is refused, which blocks DNS rebinding. A deployment must list its own
   * host names explicitly (the server never infers them).
   */
  allowedHosts?: readonly string[];
  /**
   * Bounds per remote address (the socket's own address; X-Forwarded-For is never read). Behind a reverse proxy every
   * player shares the proxy address, so raise these or pass `false` there.
   */
  perIp?: false | { maxClients?: number; maxRooms?: number; rate?: { burst: number; perSecond: number }; failedJoins?: { limit: number; windowMs: number } };
  /** Extra browser origins (exact `scheme://host:port`) allowed besides the page's own host. */
  allowedOrigins?: readonly string[];
  /**
   * Client address used for the per-address bounds. Default: the socket's own address. A deployment behind a known
   * reverse proxy passes a function that reads X-Forwarded-For ONLY for an explicit list of proxy addresses
   * (see `server/config.ts` `clientAddressFor`). Per-connection limits apply whatever this returns.
   */
  clientAddress?: (req: IncomingMessage) => string;
  /** Seed source for each match. Default: a random 31-bit integer. */
  seed?: () => number;
  /** Longest real time one catch-up may feed the engine after a stall. Default 5 s. */
  maxCatchUpSeconds?: number;
  /** Malformed frames tolerated per connection before it is closed. Default 12. */
  maxStrikes?: number;
  /** Ping interval; a connection that misses two is dropped. 0 disables. Default 15000. */
  heartbeatMs?: number;
}

/** Key for per-address limits: IPv4 as is, IPv6 by its /64 prefix (one customer controls a whole /64). */
export function ipKey(address: string): string {
  const a = address.startsWith('::ffff:') ? address.slice(7) : address;
  if (!a.includes(':')) return a;
  if (a.includes('.')) return a;
  const [head = '', tail = ''] = a.toLowerCase().split('::');
  const first = head.split(':').filter(Boolean);
  const groups = first.length >= 4 ? first : [...first, ...Array(Math.max(0, 8 - first.length - tail.split(':').filter(Boolean).length)).fill('0'), ...tail.split(':').filter(Boolean)];
  return `${groups.slice(0, 4).map(g => g.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

export const DEFAULT_ALLOWED_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]'];

export interface DuelStats {
  frames: number; intentsAccepted: number; intentsIgnoredByEngine: number; rejected: number; rateLimited: number; lateIgnored: number;
  matchesStarted: number; matchesFinished: number;
}

export interface DuelHandle {
  /** Stops the interval, closes every socket and drops every room. Resolves when the WebSocket server is closed. */
  close(): Promise<void>;
  roomCount(): number;
  clientCount(): number;
  /** Advance countdowns, engines, idle expiry and send snapshots using the injected clock. */
  tick(): void;
  stats(): DuelStats;
  /** Test aid: JSON of everything the server still holds per room. Never contains profile data. */
  inspect(): string;
  /** Number of remote addresses currently tracked for limits. */
  ipCount(): number;
}

interface Player { client: Client; name: string; look: Look; ready: boolean }
interface IpState { tokens: number; tokenAt: number; fails: number; failStart: number; blockedUntil: number }
interface Room {
  code: string;
  hostIp: string;
  players: Record<Side, Player | null>;
  phase: RoomPhase;
  lastActivity: number;
  createdAt: number;
  battle: Battle | null;
  countdownEnd: number;
  lastAdvance: number;
}
interface Client {
  id: number;
  ip: string;
  ws: WebSocket;
  room: Room | null;
  side: Side | null;
  tokens: number;
  tokenAt: number;
  strikes: number;
  joinFails: number;
  dropped: number;
  lastRateWarn: number;
  lastSeq: number;
  ackSeq: number;
  snapN: number;
  lastPong: number;
  closed: boolean;
}

const other = (s: Side): Side => (s === 'a' ? 'b' : 'a');
const SIDES: readonly Side[] = ['a', 'b'];
const MAX_DROPPED = 500;
const JOIN_FAIL_LIMIT = 6;
const BACKPRESSURE_BYTES = 512 * 1024;

export function attachDuels(server: Server, options: DuelOptions = {}): DuelHandle {
  const path = options.path ?? WS_PATH;
  const now = options.now ?? (() => performance.now());
  const tickMs = options.tickMs ?? 50;
  const countdownMs = options.countdownMs ?? 3000;
  const idleMs = options.idleMs ?? 10 * 60 * 1000;
  const maxRooms = options.maxRooms ?? 50;
  const maxClients = options.maxClients ?? 120;
  const rate = options.rate ?? { burst: 40, perSecond: 30 };
  const ipOpts = options.perIp === false ? null : {
    maxClients: options.perIp?.maxClients ?? 16, maxRooms: options.perIp?.maxRooms ?? 8,
    rate: options.perIp?.rate ?? { burst: 160, perSecond: 100 }, failedJoins: options.perIp?.failedJoins ?? { limit: 20, windowMs: 60_000 },
  };
  const allowedHosts = new Set((options.allowedHosts ?? DEFAULT_ALLOWED_HOSTS).map(h => h.toLowerCase()));
  for (const h of allowedHosts) if (/[/@]|:\d+$/.test(h) && !h.startsWith('[')) throw new Error(`allowedHosts takes bare host names (no port, path or userinfo): ${h}`);
  const ips = new Map<string, IpState>();
  const maxCatchUp = options.maxCatchUpSeconds ?? 5;
  const maxStrikes = options.maxStrikes ?? 12;
  const heartbeatMs = options.heartbeatMs ?? 15000;
  const allowedOrigins = new Set((options.allowedOrigins ?? []).map(o => o.toLowerCase()));
  const maxRoomMs = options.maxRoomMs ?? 2 * 60 * 60 * 1000;
  const newSeed = options.seed ?? ((): number => randomInt(1, 0x7fffffff));

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES, perMessageDeflate: false });
  const rooms = new Map<string, Room>();
  const clients = new Set<Client>();
  const stats: DuelStats = { frames: 0, intentsAccepted: 0, intentsIgnoredByEngine: 0, rejected: 0, rateLimited: 0, lateIgnored: 0, matchesStarted: 0, matchesFinished: 0 };
  let serial = 0;
  const ipState = (ip: string, t: number): IpState => {
    let st = ips.get(ip);
    if (!st) { st = { tokens: ipOpts?.rate.burst ?? 0, tokenAt: t, fails: 0, failStart: t, blockedUntil: 0 }; ips.set(ip, st); }
    return st;
  };
  const remoteIp = (req: IncomingMessage): string => {
    return ipKey(options.clientAddress ? options.clientAddress(req) : (req.socket.remoteAddress ?? 'unknown'));
  };
  let closing = false;
  let lastHeartbeat = now();

  // ------------------------------------------------------------ sending

  function send(c: Client, m: ServerMessage): void {
    if (c.closed || c.ws.readyState !== WebSocket.OPEN) return;
    if (c.ws.bufferedAmount > BACKPRESSURE_BYTES) { c.ws.terminate(); return; }
    c.ws.send(encode(m));
  }
  function sendError(c: Client, code: ErrorCode, text: string): void {
    stats.rejected++;
    send(c, { t: 'error', code, text });
  }
  function strike(c: Client, code: ErrorCode, text: string): void {
    sendError(c, code, text);
    c.strikes++;
    if (c.strikes >= maxStrikes) c.ws.close(1008, 'too many invalid frames');
  }

  function playersView(room: Room): PlayerView[] {
    const out: PlayerView[] = [];
    for (const side of SIDES) { const p = room.players[side]; if (p) out.push({ side, name: p.name, look: p.look, ready: p.ready }); }
    return out;
  }
  function sendRoom(room: Room): void {
    const players = playersView(room);
    for (const side of SIDES) {
      const p = room.players[side];
      if (p) send(p.client, { t: 'room', v: PROTOCOL_VERSION, code: room.code, you: side, phase: room.phase, players });
    }
  }

  // ------------------------------------------------------------ snapshots

  function selfView(s: SideState, b: Battle, side: Side): SelfView {
    const l = s.ledger;
    return {
      spirit: s.spirit, charge: s.charge, stage: s.stage, wardBroken: s.wardBroken, panic: s.panicLeft > 0,
      hand: s.hand.map(c => ({ id: c.id, name: c.name, text: c.text, stars: c.stars, power: c.power, heal: c.heal })),
      task: s.task ? { kind: s.task.kind, cardId: s.task.cardId, name: s.task.name, text: s.task.text, typed: s.task.typed, wrong: s.task.wrong, stars: s.task.stars, damage: s.task.damage, heal: s.task.heal } : null,
      curse: s.curse ? {
        kind: s.curse.kind, phase: s.curse.phase, telegraphLeft: s.curse.telegraphLeft, timeLeft: s.curse.timeLeft, shown: s.curse.shown, target: s.curse.target,
        typed: s.curse.typed, wrong: s.curse.wrong, keys: [...s.curse.keys], index: s.curse.index, names: [...s.curse.names], cleared: [...s.curse.cleared], restarts: s.curse.restarts,
      } : null,
      jinx: s.jinx ? { left: s.jinx.left, resisted: s.jinx.resisted, original: s.jinx.original, replacement: s.jinx.replacement, wordIndex: s.jinx.wordIndex } : null,
      jinxNote: s.jinxNote ? { ...s.jinxNote } : null,
      ledger: { attempts: l.attempts, correct: l.correct, mistakes: l.mistakes, words: l.words },
      accuracy: accuracyOf(b, side), wpm: wpmOf(b, side), pace: paceOf(b, side),
    };
  }
  function foeView(s: SideState, b: Battle, side: Side): FoeView {
    return {
      spirit: s.spirit, charge: s.charge, stage: s.stage, wardBroken: s.wardBroken, panic: s.panicLeft > 0,
      task: s.task ? { kind: s.task.kind, cardId: s.task.cardId, name: s.task.name, stars: s.task.stars, typedCount: s.task.typed.length, length: s.task.text.length } : null,
      curse: s.curse ? { kind: s.curse.kind, phase: s.curse.phase } : null,
      jinx: s.jinx !== null, accuracy: accuracyOf(b, side), pace: paceOf(b, side),
    };
  }
  function snapshot(room: Room, c: Client, side: Side): Snapshot | null {
    const b = room.battle;
    if (!b) return null;
    const foe = other(side);
    const events: EventView[] = b.events.map(e => ({
      id: e.id, at: e.at, kind: e.kind, ...(e.side ? { side: e.side } : {}), ...(e.target ? { target: e.target } : {}), ...(e.amount !== undefined ? { amount: e.amount } : {}),
      // The opponent's wrong keys are their own business: say that it happened, not which key.
      text: e.kind === 'typo' && e.side !== side ? `${b.config.names[e.side ?? foe]} mistyped.` : e.text,
      // v6: the public spell name on prepare/launch events (already in the text), for the caster's pose and pop-up.
      ...((e.kind === 'prepare' || e.kind === 'launch') && e.spell ? { spell: e.spell } : {}),
    }));
    return {
      t: 'snap', n: ++c.snapN, ack: c.ackSeq, you: side, time: b.time,
      phase: b.phase === 'cutin' ? 'cutin' : b.phase === 'won' ? 'won' : 'playing',
      cutin: b.cutin ? { side: b.cutin.side, left: b.cutin.left } : null,
      me: selfView(b.sides[side], b, side), foe: foeView(b.sides[foe], b, foe),
      lane: b.lane.map(p => ({ id: p.id, from: p.from, kind: p.kind, damage: p.damage, pos: p.pos, ...(p.curse ? { curse: p.curse } : {}), ...(p.finisher ? { finisher: true } : {}) })),
      events,
    };
  }
  function sendSnapshots(room: Room): void {
    for (const side of SIDES) {
      const p = room.players[side];
      if (!p) continue;
      const s = snapshot(room, p.client, side);
      if (s) send(p.client, s);
    }
  }

  // ------------------------------------------------------------ match lifecycle

  function detach(room: Room): void {
    for (const side of SIDES) {
      const p = room.players[side];
      if (p) { p.client.room = null; p.client.side = null; p.client.lastSeq = -1; p.client.ackSeq = -1; }
      room.players[side] = null;
    }
    room.battle = null;
    rooms.delete(room.code);
  }

  function statsOf(b: Battle): Record<Side, PlayerStats> {
    const one = (side: Side): PlayerStats => ({ accuracy: accuracyOf(b, side), mistakes: b.sides[side].ledger.mistakes, words: b.sides[side].ledger.words, wpm: wpmOf(b, side) });
    return { a: one('a'), b: one('b') };
  }
  const ZERO: PlayerStats = { accuracy: 100, mistakes: 0, words: 0, wpm: 0 };

  function sendEnd(room: Room, winner: Side | null, reason: EndReason, text: string, st: Record<Side, PlayerStats>, seconds: number): void {
    for (const side of SIDES) {
      const p = room.players[side];
      if (p) send(p.client, { t: 'end', you: side, winner, reason, text, stats: st, seconds });
    }
  }

  function finishByEngine(room: Room): void {
    const b = room.battle;
    if (!b || b.phase !== 'won' || !b.result) return;
    sendSnapshots(room);
    const winner = b.result.winner;
    const text = `${b.config.names[winner]}'s final seal arrived. The contract breaks.`;
    sendEnd(room, winner, 'seal', text, statsOf(b), b.time);
    stats.matchesFinished++;
    room.phase = 'ended';
    room.battle = null;
    for (const side of SIDES) { const p = room.players[side]; if (p) p.ready = false; }
    sendRoom(room);
  }

  function startMatch(room: Room, t: number): void {
    const a = room.players.a as Player;
    const b = room.players.b as Player;
    const cfg = duelConfig(newSeed(), { a: a.name, b: b.name });
    room.battle = createBattle(cfg);
    room.phase = 'countdown';
    room.countdownEnd = t + countdownMs;
    stats.matchesStarted++;
    for (const side of SIDES) {
      const p = room.players[side] as Player;
      p.client.lastSeq = -1;
      p.client.ackSeq = -1;
      send(p.client, { t: 'start', you: side, countdownMs, names: { a: a.name, b: b.name }, looks: { a: a.look, b: b.look } });
    }
    sendRoom(room);
  }

  /** Moves a countdown into play once its time is up. Deterministic: side a confirms, then side b. */
  function beginIfDue(room: Room, t: number): void {
    if (room.phase !== 'countdown' || !room.battle || t < room.countdownEnd) return;
    let bt = room.battle;
    bt = apply(bt, { side: 'a', t: 'confirm' });
    bt = apply(bt, { side: 'b', t: 'confirm' });
    room.battle = bt;
    room.phase = 'playing';
    room.lastAdvance = t;
    sendRoom(room);
  }

  function advance(room: Room, t: number): void {
    if (room.phase !== 'playing' || !room.battle) return;
    let dt = (t - room.lastAdvance) / 1000;
    if (!(dt > 0)) return;
    room.lastAdvance = t;
    dt = Math.min(dt, maxCatchUp);
    let b = room.battle;
    while (dt > 1e-9 && (b.phase === 'playing' || b.phase === 'cutin')) {
      const h = Math.min(dt, BALANCE.maxDtPerCall);
      b = step(b, h);
      dt -= h;
    }
    room.battle = b;
    finishByEngine(room);
  }

  function closeRoomWith(room: Room, msg: ServerMessage | null, closeSockets: boolean): void {
    const members = SIDES.map(s => room.players[s]).filter((p): p is Player => p !== null);
    detach(room);
    for (const p of members) {
      if (msg) send(p.client, msg);
      if (closeSockets) p.client.ws.close(1000, 'room closed');
    }
  }

  function leaveRoom(c: Client): void {
    const room = c.room;
    const side = c.side;
    if (!room || !side) return;
    const stay = room.players[other(side)];
    if (room.phase === 'lobby') {
      if (side === 'a') { closeRoomWith(room, stay ? { t: 'closed', reason: 'host-left' } : null, false); return; }
      room.players.b = null;
      c.room = null; c.side = null;
      if (room.players.a) room.players.a.ready = false;
      sendRoom(room);
      return;
    }
    const inMatch = room.phase === 'countdown' || room.phase === 'playing';
    const st = room.battle ? statsOf(room.battle) : { a: ZERO, b: ZERO };
    const seconds = room.battle?.time ?? 0;
    room.players[side] = null;
    c.room = null; c.side = null;
    if (!stay) { detach(room); return; }
    if (inMatch) {
      const remaining = other(side);
      send(stay.client, { t: 'end', you: remaining, winner: remaining, reason: 'opponent-left', text: 'Your opponent left or disconnected. The match is over.', stats: st, seconds });
      stats.matchesFinished++;
      detach(room);
    } else {
      closeRoomWith(room, { t: 'closed', reason: 'opponent-left' }, false);
    }
  }

  // ------------------------------------------------------------ message handling

  function makeCode(): string {
    for (let i = 0; i < 200; i++) {
      let code = '';
      for (let k = 0; k < ROOM_CODE_LENGTH; k++) code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
      if (!rooms.has(code)) return code;
    }
    throw new Error('no free room code');
  }

  function handle(c: Client, m: ClientMessage, t: number): void {
    const room = c.room;
    if (room) { beginIfDue(room, t); advance(room, t); }
    switch (m.t) {
      case 'create': {
        if (c.room) { sendError(c, 'already-in-room', 'Leave the current room first.'); return; }
        if (rooms.size >= maxRooms) { sendError(c, 'busy', 'The server has too many rooms right now. Try again later.'); return; }
        if (ipOpts && [...rooms.values()].filter(x => x.hostIp === c.ip).length >= ipOpts.maxRooms) { sendError(c, 'busy', 'This address already has the most rooms it may hold.'); return; }
        const r: Room = { code: makeCode(), hostIp: c.ip, players: { a: { client: c, name: SEAT.a, look: HERO_LOOK, ready: false }, b: null }, phase: 'lobby', lastActivity: t, createdAt: t, battle: null, countdownEnd: 0, lastAdvance: t };
        rooms.set(r.code, r);
        c.room = r; c.side = 'a';
        sendRoom(r);
        return;
      }
      case 'join': {
        if (c.room) { sendError(c, 'already-in-room', 'Leave the current room first.'); return; }
        if (ipOpts) {
          const st = ipState(c.ip, t);
          if (t < st.blockedUntil) { sendError(c, 'rate-limit', 'Too many wrong codes from this address. Try again in a minute.'); return; }
        }
        const r = rooms.get(m.code);
        if (!r) {
          c.joinFails++;
          if (ipOpts) {
            const st = ipState(c.ip, t);
            if (t - st.failStart > ipOpts.failedJoins.windowMs) { st.failStart = t; st.fails = 0; }
            if (++st.fails >= ipOpts.failedJoins.limit) st.blockedUntil = t + ipOpts.failedJoins.windowMs;
          }
          sendError(c, 'not-found', 'No room has that code.');
          if (c.joinFails >= JOIN_FAIL_LIMIT) c.ws.close(1008, 'too many wrong codes');
          return;
        }
        if (r.players.b || r.phase !== 'lobby') { sendError(c, 'full', 'That room already has two players.'); return; }
        r.players.b = { client: c, name: SEAT.b, look: HERO_LOOK, ready: false };
        c.room = r; c.side = 'b';
        r.lastActivity = t;
        sendRoom(r);
        return;
      }
      case 'ready': {
        if (!room || !c.side) { sendError(c, 'no-room', 'Create or join a room first.'); return; }
        const me = room.players[c.side] as Player;
        room.lastActivity = t;
        if (room.phase === 'lobby' || room.phase === 'ended') {
          me.ready = m.on;
          sendRoom(room);
          const a = room.players.a;
          const b = room.players.b;
          // Double ready is deterministic: the second ready message processed starts the match, exactly once,
          // because the phase leaves `lobby`/`ended` before any later message is looked at.
          if (a && b && a.ready && b.ready) startMatch(room, t);
          return;
        }
        if (m.on && me.ready) return;
        sendError(c, 'phase', 'The match has already started.');
        return;
      }
      case 'leave':
        leaveRoom(c);
        return;
      case 'intent': {
        if (!room || !c.side) { sendError(c, 'no-room', 'Create or join a room first.'); return; }
        if (room.phase === 'ended') { stats.lateIgnored++; return; }
        if (room.phase !== 'playing' || !room.battle) { sendError(c, 'phase', 'The match has not started yet.'); return; }
        if (m.seq <= c.lastSeq) { sendError(c, 'bad-field', 'seq must increase.'); return; }
        c.lastSeq = m.seq;
        c.ackSeq = m.seq;
        room.lastActivity = t;
        const side = c.side;
        let intent: Intent;
        switch (m.kind) {
          case 'key': intent = { side, t: 'key', key: m.key }; break;
          case 'choose': intent = { side, t: 'choose', n: m.n }; break;
          case 'peek': intent = { side, t: 'peek' }; break;
          case 'ultimate': intent = { side, t: 'ultimate' }; break;
          default: intent = { side, t: 'confirm' };
        }
        const before = room.battle;
        const after = apply(before, intent);
        if (after === before) stats.intentsIgnoredByEngine++; else stats.intentsAccepted++;
        room.battle = after;
        finishByEngine(room);
        return;
      }
    }
  }

  function onMessage(c: Client, data: RawData, isBinary: boolean): void {
    const t = now();
    if (c.ws.readyState !== WebSocket.OPEN) { stats.frames++; return; }
    try {
      // Token bucket on every frame, so floods of invalid frames are limited too.
      c.tokens = Math.min(rate.burst, c.tokens + ((t - c.tokenAt) / 1000) * rate.perSecond);
      c.tokenAt = t;
      if (c.tokens < 1) {
        stats.rateLimited++;
        c.dropped++;
        if (t - c.lastRateWarn >= 1000) { c.lastRateWarn = t; sendError(c, 'rate-limit', 'Too many messages. Slow down.'); }
        if (c.dropped >= MAX_DROPPED) c.ws.close(1008, 'flooding');
        return;
      }
      c.tokens -= 1;
      if (ipOpts) {
        const st = ipState(c.ip, t);
        st.tokens = Math.min(ipOpts.rate.burst, st.tokens + ((t - st.tokenAt) / 1000) * ipOpts.rate.perSecond);
        st.tokenAt = t;
        if (st.tokens < 1) {
          stats.rateLimited++;
          c.dropped++;
          if (t - c.lastRateWarn >= 1000) { c.lastRateWarn = t; sendError(c, 'rate-limit', 'Too many messages from this address. Slow down.'); }
          if (c.dropped >= MAX_DROPPED) c.ws.close(1008, 'flooding');
          return;
        }
        st.tokens -= 1;
      }
      if (isBinary) { strike(c, 'bad-frame', 'Frames must be text.'); return; }
      const raw = Array.isArray(data) ? Buffer.concat(data).toString('utf8') : Buffer.isBuffer(data) ? data.toString('utf8') : Buffer.from(data).toString('utf8');
      const parsed = parseClientFrame(raw);
      if (!parsed.ok) { strike(c, parsed.code, parsed.text); return; }
      handle(c, parsed.value, t);
    } catch {
      // A bug in one room must not stop the others: drop this connection (and with it its room).
      c.ws.terminate();
    } finally {
      stats.frames++;
    }
  }

  function onConnection(ws: WebSocket, ip: string): void {
    const t = now();
    const c: Client = {
      id: ++serial, ip, ws, room: null, side: null, tokens: rate.burst, tokenAt: t, strikes: 0, joinFails: 0, dropped: 0, lastRateWarn: -Infinity,
      lastSeq: -1, ackSeq: -1, snapN: 0, lastPong: t, closed: false,
    };
    clients.add(c);
    ws.on('message', (data, isBinary) => onMessage(c, data, isBinary));
    ws.on('pong', () => { c.lastPong = now(); });
    ws.on('error', () => { /* a socket error is followed by close */ });
    ws.on('close', () => {
      c.closed = true;
      clients.delete(c);
      leaveRoom(c);
    });
  }

  // ------------------------------------------------------------ upgrade and origin

  /** Host header without port, lower case; IPv6 keeps its brackets. */
  const hostName = (h: string | undefined): string | null => {
    if (!h) return null;
    const m = /^(\[[^\]]+\]|[^:\s]+)(?::\d{1,5})?$/.exec(h.trim().toLowerCase());
    return m ? (m[1] as string) : null;
  };
  function originOk(req: IncomingMessage): boolean {
    // Host must be one we were told about (DNS rebinding sends the attacker's own name here).
    const host = hostName(req.headers.host);
    if (!host || !allowedHosts.has(host)) return false;
    const origin = req.headers.origin;
    if (origin === undefined) return true; // not a browser page
    if (allowedOrigins.has(origin.toLowerCase())) return true;
    try {
      const u = new URL(origin);
      return (u.protocol === 'http:' || u.protocol === 'https:') && u.host.toLowerCase() === (req.headers.host as string).toLowerCase();
    } catch { return false; }
  }
  function refuse(socket: Duplex, status: string): void {
    socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    socket.destroy();
  }
  function onUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    socket.on('error', () => { /* a reset while refusing must not crash the server */ });
    let pathname = '';
    try { pathname = new URL(req.url ?? '/', 'http://local').pathname; } catch { refuse(socket, '400 Bad Request'); return; }
    if (pathname !== path) { refuse(socket, '404 Not Found'); return; }
    if (!originOk(req)) { refuse(socket, '403 Forbidden'); return; }
    if (closing || clients.size >= maxClients) { refuse(socket, '503 Service Unavailable'); return; }
    const ip = remoteIp(req);
    if (ipOpts && [...clients].filter(c => c.ip === ip).length >= ipOpts.maxClients) { refuse(socket, '503 Service Unavailable'); return; }
    wss.handleUpgrade(req, socket, head, ws => onConnection(ws, ip));
  }
  server.on('upgrade', onUpgrade);

  // ------------------------------------------------------------ ticking

  function tick(): void {
    const t = now();
    for (const room of [...rooms.values()]) {
      if (!rooms.has(room.code)) continue;
      try {
        if (t - room.lastActivity >= idleMs || t - room.createdAt >= maxRoomMs) { expire(room); continue; }
        beginIfDue(room, t);
        advance(room, t);
        if (room.phase === 'playing' && room.battle) sendSnapshots(room);
      } catch {
        closeRoomWith(room, { t: 'closed', reason: 'server-closing' }, true);
      }
    }
    if (ips.size > 0) {
      const live = new Set([...clients].map(c => c.ip));
      for (const [ip, st] of ips) if (!live.has(ip) && t >= st.blockedUntil && t - st.tokenAt > 60_000) ips.delete(ip);
    }
    if (heartbeatMs > 0 && t - lastHeartbeat >= heartbeatMs) {
      lastHeartbeat = t;
      for (const c of [...clients]) {
        if (t - c.lastPong >= heartbeatMs * 2.5) { c.ws.terminate(); continue; }
        try { c.ws.ping(); } catch { /* closing */ }
      }
    }
  }

  function expire(room: Room): void {
    const inMatch = room.phase === 'countdown' || room.phase === 'playing';
    const st = room.battle ? statsOf(room.battle) : { a: ZERO, b: ZERO };
    const seconds = room.battle?.time ?? 0;
    if (inMatch) {
      sendEnd(room, null, 'idle', 'The room was idle for 10 minutes (or reached its time limit) and has closed.', st, seconds);
      stats.matchesFinished++;
      closeRoomWith(room, null, true);
    } else {
      closeRoomWith(room, { t: 'closed', reason: 'idle' }, true);
    }
  }

  const timer = tickMs > 0 ? setInterval(tick, tickMs) : null;
  timer?.unref();

  return {
    roomCount: () => rooms.size,
    clientCount: () => clients.size,
    tick,
    stats: () => ({ ...stats }),
    ipCount: () => ips.size,
    inspect: () => JSON.stringify([...rooms.values()].map(r => ({ code: r.code, phase: r.phase, battle: r.battle, players: SIDES.map(s => r.players[s] ? { name: r.players[s]?.name, look: r.players[s]?.look } : null) }))),
    async close(): Promise<void> {
      closing = true;
      if (timer) clearInterval(timer);
      server.off('upgrade', onUpgrade);
      for (const room of [...rooms.values()]) closeRoomWith(room, { t: 'closed', reason: 'server-closing' }, false);
      for (const c of [...clients]) c.ws.terminate();
      clients.clear();
      await new Promise<void>(resolve => wss.close(() => resolve()));
    },
  };
}
