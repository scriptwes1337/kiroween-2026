// Private duel: lobby, ready, countdown, battle and result for two people on the same server.
// The server is authoritative (server/duels.ts runs the shared engine). This screen sends intents only and draws
// the latest snapshot. Name and appearance enums are the only profile data that leave the browser.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useApp } from '../app/context.ts';
import { Hand } from '../battle/Hand.tsx';
import { CastPanel } from '../battle/CastPanel.tsx';
import { CursePanel } from '../battle/CursePanel.tsx';
import { Cutin } from '../battle/Cutin.tsx';
import { Lane } from '../battle/Lane.tsx';
import { TypingStrip } from '../battle/TypingStrip.tsx';
import { nextStrip } from '../battle/stripEvent.ts';
import { actorPose, castCaption, poseOf } from '../battle/fx/events.ts';
import { CastNote } from '../battle/CastNote.tsx';
import type { Strip } from '../battle/stripEvent.ts';
import hud from '../battle/Hud.module.css';
import stage from '../battle/Stage.module.css';
import { actionsFor } from '../services/audio/director.ts';
import { keyToAction } from '../services/input.ts';
import { BALANCE } from '../shared/engine/balance.ts';
import { canLaunchOrdinary, effectivePace } from '../shared/engine/battle.ts';
import { duelConfig } from '../shared/engine/modes.ts';
import type { Battle, CurseState, GameEvent, Packet, Side, SideState, Task } from '../shared/engine/types.ts';
import { other } from '../shared/engine/types.ts';
import { LOOK_KEYS, NAME_MAX, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, WS_PATH, encode, parseCode, parseServerFrame, projectLook, safeWireLook } from '../shared/protocol.ts';
import type { ClientMessage, ErrorCode, IntentBody, Look, PlayerView, ServerMessage, Snapshot } from '../shared/protocol.ts';
import { Button } from '../ui/Button.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Meter } from '../ui/Meter.tsx';
import { WizardFace } from '../ui/Portraits.tsx';
import { WizardSvg } from '../ui/WizardSvg.tsx';
import { DuelFinaleView } from '../cinematics/DuelFinaleView.tsx';
import { DUEL_SEAT_NAME, FIXED_HERO } from '../app/hero.ts';
import { duelFinaleKind } from '../cinematics/duel.ts';

/** The fixed hero's wire look (appearance keys only), the display fallback for a malformed server look. */
const CLIENT_HERO_LOOK: Look = projectLook(FIXED_HERO as unknown as Record<string, unknown>) as Look;
import styles from './DuelSlot.module.css';

// ---------------------------------------------------------------- transport (no UI)

export interface TransportHandlers {
  open: () => void;
  message: (m: ServerMessage) => void;
  close: (info: { code: number; wasOpen: boolean }) => void;
}

/** Typed client for the duel server. One socket, one room. There is no reconnect: a lost connection ends the duel. */
export class DuelTransport {
  private ws: WebSocket | null = null;
  private seq = 0;
  private opened = false;
  private readonly url: string;
  private readonly on: TransportHandlers;
  constructor(url: string, on: TransportHandlers) { this.url = url; this.on = on; }

  static defaultUrl(loc: Pick<Location, 'protocol' | 'host'>): string {
    return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}${WS_PATH}`;
  }
  open(): void {
    if (this.ws) return;
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => { this.opened = true; this.on.open(); };
    ws.onmessage = ev => {
      if (typeof ev.data !== 'string') return;
      const m = parseServerFrame(ev.data);
      if (m) this.on.message(m);
    };
    ws.onclose = ev => { this.ws = null; this.on.close({ code: ev.code, wasOpen: this.opened }); };
    ws.onerror = () => { /* onclose follows */ };
  }
  send(m: ClientMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(encode(m));
    return true;
  }
  intent(body: IntentBody): boolean { return this.send({ t: 'intent', seq: this.seq++, ...body } as ClientMessage); }
  close(): void { const ws = this.ws; this.ws = null; if (ws) { ws.onclose = null; ws.close(1000, 'leave'); } }
}

// ---------------------------------------------------------------- state

type Screen = 'menu' | 'lobby' | 'countdown' | 'battle' | 'ended' | 'closed';
type StartMsg = Extract<ServerMessage, { t: 'start' }>;
type EndMsg = Extract<ServerMessage, { t: 'end' }>;

export interface DuelState {
  screen: Screen; code: string; you: Side | null; players: PlayerView[]; start: StartMsg | null; startedAt: number;
  snap: Snapshot | null; end: EndMsg | null; notice: string; error: string; busy: boolean;
}
export const INITIAL: DuelState = { screen: 'menu', code: '', you: null, players: [], start: null, startedAt: 0, snap: null, end: null, notice: '', error: '', busy: false };

export const ERROR_TEXT: Record<ErrorCode, string> = {
  'bad-json': 'The server could not read that message.', 'bad-frame': 'The server could not read that message.', 'too-large': 'That message was too large.',
  'unknown-type': 'The server did not understand that.', 'bad-field': 'The server refused those details.', phase: 'That is not possible right now.',
  'not-found': 'No room has that code. Check it with your friend.', full: 'That room already has two players.', busy: 'The server has too many rooms right now. Try again later.',
  'already-in-room': 'You are already in a room.', 'no-room': 'You are not in a room.', 'rate-limit': 'Too many messages. Slow down.',
};
const CLOSED_TEXT: Record<Extract<ServerMessage, { t: 'closed' }>['reason'], string> = {
  'opponent-left': 'Your opponent left the room.', idle: 'The room was idle for 10 minutes and closed.', 'server-closing': 'The server is shutting down.', 'host-left': 'The host left, so the room closed.',
};

export type Action = { type: 'msg'; msg: ServerMessage; now: number } | { type: 'busy' } | { type: 'lost'; wasOpen: boolean } | { type: 'reset' } | { type: 'error'; text: string };

export function reduce(s: DuelState, a: Action): DuelState {
  switch (a.type) {
    case 'reset': return INITIAL;
    case 'busy': return { ...s, busy: true, error: '' };
    case 'error': return { ...s, busy: false, error: a.text };
    case 'lost':
      if (s.screen === 'menu') return { ...s, busy: false, error: a.wasOpen ? 'The connection closed.' : 'Could not reach the duel server. Is it running on this address?' };
      if (s.screen === 'ended' || s.screen === 'closed') return s;
      return { ...s, screen: 'closed', notice: 'The connection was lost, so the duel is over. Duels cannot be resumed.' };
    case 'msg': {
      const m = a.msg;
      switch (m.t) {
        case 'room': {
          const screen: Screen = s.screen === 'menu' ? 'lobby' : s.screen;
          // v7 batch 4: a malformed look (an older or faulty server sent null) is shown as the fixed hero, never a crash.
          return { ...s, screen, code: m.code, you: m.you, players: m.players.map(p => ({ ...p, look: safeWireLook(p.look, CLIENT_HERO_LOOK) })), busy: false, error: '' };
        }
        case 'start': return { ...s, screen: 'countdown', start: { ...m, looks: { a: safeWireLook(m.looks?.a, CLIENT_HERO_LOOK), b: safeWireLook(m.looks?.b, CLIENT_HERO_LOOK) } }, startedAt: a.now, snap: null, end: null, notice: '' };
        case 'snap': return { ...s, screen: s.screen === 'ended' || s.screen === 'closed' ? s.screen : 'battle', snap: m };
        case 'end': return { ...s, screen: 'ended', end: m };
        case 'closed': return { ...s, screen: 'closed', notice: CLOSED_TEXT[m.reason] };
        case 'error':
          return s.screen === 'menu' ? { ...s, busy: false, error: ERROR_TEXT[m.code] ?? m.text } : { ...s, notice: ERROR_TEXT[m.code] ?? m.text };
      }
    }
  }
}

// ---------------------------------------------------------------- snapshot to the battle components' shape

const flip = (viewer: Side, s: Side): Side => (viewer === 'a' ? s : other(s));

function sideFromSelf(snap: Snapshot): SideState {
  const me = snap.me;
  const task: Task | null = me.task ? { ...me.task, original: me.task.text, linked: 0 } : null;
  const curse: CurseState | null = me.curse ? { ...me.curse } : null;
  const secs = me.wpm > 0 ? (me.ledger.correct / BALANCE.characterWord) / (me.wpm / 60) : 0;
  return {
    control: 'human', spirit: me.spirit, charge: me.charge, stage: me.stage, task,
    hand: me.hand.map(c => ({ id: c.id, name: c.name, text: c.text, stars: Math.min(5, Math.max(1, c.stars)) as 1 | 2 | 3 | 4 | 5, effect: c.heal > 0 ? 'ward' : 'damage', power: c.power, heal: c.heal })),
    handRound: 0, previousHandIds: [], scriptIndex: 0, ledger: { ...me.ledger }, panicLeft: me.panic ? 1 : 0, curse,
    jinx: me.jinx ? { phase: 'telegraph', ...me.jinx } : null, jinxQueued: false, jinxNote: me.jinxNote ? { ...me.jinxNote } : null, grace: 0, memory: null,
    pressure: 0, nextCastAt: 0, planIndex: 0, completedCasts: 0, wardBroken: me.wardBroken, ready: true, activeSeconds: secs,
    ...(me.pace ? { paceView: { ...me.pace } } : {}),
  };
}
function sideFromFoe(snap: Snapshot): SideState {
  const f = snap.foe;
  const base = sideFromSelf({ ...snap, me: { ...snap.me, hand: [], task: null, curse: null, jinx: null, jinxNote: null, spirit: f.spirit, charge: f.charge, stage: f.stage, wardBroken: f.wardBroken, panic: f.panic } });
  // v7: the opponent's own pace aggregate from the server (never the viewer's).
  const { paceView: _mine, ...rest } = base;
  void _mine;
  return f.pace ? { ...rest, paceView: { ...f.pace } } : rest;
}

/** Builds the Battle shape the shared battle components draw from. The viewer is always side `a` here. */
export function toBattle(snap: Snapshot, names: Record<Side, string>): Battle {
  const v = snap.you;
  const mine = names[v];
  const theirs = names[other(v)];
  const events: GameEvent[] = snap.events.map(e => ({
    id: e.id, at: e.at, kind: e.kind, text: e.text,
    ...(e.side ? { side: flip(v, e.side) } : {}), ...(e.target ? { target: flip(v, e.target) } : {}), ...(e.amount !== undefined ? { amount: e.amount } : {}),
    ...(e.spell ? { spell: e.spell } : {}),
  }));
  const lane: Packet[] = snap.lane.map(p => ({
    id: p.id, from: flip(v, p.from), kind: p.kind, damage: p.damage, pos: v === 'a' ? p.pos : 1 - p.pos,
    ...(p.curse ? { curse: p.curse } : {}), ...(p.finisher ? { finisher: true } : {}),
  }));
  return {
    config: duelConfig(0, { a: mine, b: theirs }), time: snap.time, phase: snap.phase, resumePhase: null, rng: 0,
    sides: { a: sideFromSelf(snap), b: sideFromFoe(snap) }, lane, packetSerial: 0, events, eventSerial: 0, hint: null, hintsSeen: [],
    cutin: snap.cutin ? { side: flip(v, snap.cutin.side), left: snap.cutin.left } : null, result: null,
  };
}

const cleanLook = (w: Look): Look => Object.fromEntries(LOOK_KEYS.map(k => [k, w[k]])) as unknown as Look;
const sendName = (n: string): string => (n.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) || 'Wayfarer');

// ---------------------------------------------------------------- screen

export function DuelSlot() {
  const app = useApp();
  const [st, dispatch] = useReducer(reduce, INITIAL);
  const net = useRef<DuelTransport | null>(null);
  const pending = useRef<ClientMessage | null>(null);
  const stRef = useRef(st);
  stRef.current = st;

  const name = sendName(app.wizard.name);
  // v7: both players are the same fixed hero; the seat label (host or guest) is the only name sent.
  const look = useMemo(() => cleanLook(FIXED_HERO), []);
  const leaveToTitle = useCallback((a?: { origin: 'key' | 'pointer'; repeat: boolean }) => { net.current?.close(); net.current = null; app.send({ type: 'open', target: 'title' }, a); }, [app]);

  // The socket belongs to this screen: leaving the screen leaves the room.
  useEffect(() => () => { net.current?.close(); net.current = null; }, []);

  const connect = useCallback((first: ClientMessage) => {
    pending.current = first;
    dispatch({ type: 'busy' });
    const t = new DuelTransport(DuelTransport.defaultUrl(window.location), {
      open: () => { const m = pending.current; pending.current = null; if (m) t.send(m); },
      message: msg => dispatch({ type: 'msg', msg, now: performance.now() }),
      close: info => dispatch({ type: 'lost', wasOpen: info.wasOpen }),
    });
    net.current = t;
    t.open();
  }, []);

  const toMenu = useCallback(() => { net.current?.close(); net.current = null; dispatch({ type: 'reset' }); }, []);
  const leaveRoom = useCallback(() => { net.current?.send({ t: 'leave' }); toMenu(); }, [toMenu]);
  const setReady = useCallback((on: boolean) => { net.current?.send({ t: 'ready', on }); }, []);
  const intent = useCallback((b: IntentBody) => { net.current?.intent(b); }, []);

  let body;
  switch (st.screen) {
    case 'menu': body = <Menu st={st} name={name} look={look} onCreate={() => connect({ t: 'create', name: DUEL_SEAT_NAME.host, look })} onJoin={code => connect({ t: 'join', code, name: DUEL_SEAT_NAME.guest, look })} onBack={a => leaveToTitle(a)} />; break;
    case 'lobby': body = <Lobby st={st} onReady={setReady} onLeave={leaveRoom} />; break;
    case 'countdown': body = <Countdown st={st} onLeave={leaveRoom} />; break;
    case 'battle': body = st.snap && st.start ? <DuelBattle snap={st.snap} start={st.start} notice={st.notice} onIntent={intent} onLeave={leaveRoom} /> : null; break;
    case 'ended': body = <Result st={st} onReady={setReady} onLeave={leaveToTitle} onMenu={leaveRoom} />; break;
    default: body = <Closed st={st} onMenu={toMenu} onTitle={leaveToTitle} />;
  }
  return <section className={styles.duel} data-screen-name="duel" data-duel-screen={st.screen}>{body}</section>;
}

// ---------------------------------------------------------------- menu and lobby

function Menu({ st, name, look, onCreate, onJoin, onBack }: { st: DuelState; name: string; look: Look; onCreate: () => void; onJoin: (code: string) => void; onBack: (a: { origin: 'key' | 'pointer'; repeat: boolean }) => void }) {
  const [code, setCode] = useState('');
  const parsed = parseCode(code);
  return (
    <div className={styles.menu}>
      <h1 className={styles.h1}>Private duel</h1>
      <p className={styles.lead}>Two people, one room code. You both type real spells at each other. The server keeps the score, so neither side can cheat.</p>
      <div className={styles.who}>
        <WizardFace className={styles.whoFace} look={look} />
        <p>You play as <b data-duel-name>{name}</b>. In a room the host is the {DUEL_SEAT_NAME.host} and the guest the {DUEL_SEAT_NAME.guest}.</p>
      </div>
      <p className={styles.privacy} data-duel-privacy>Sent to the server: your name and look. Your pronouns, bio and settings never leave this device. While a duel runs, your keystrokes go to the server and are dropped when it ends. This runs on this server only; it is not an Internet matchmaking service.</p>
      <div className={styles.row}>
        <Button variant="primary" autoFocus disabled={st.busy} onActivate={onCreate} data-action="duel-create">Create a room</Button>
      </div>
      <form className={styles.row} onSubmit={e => { e.preventDefault(); if (parsed && !st.busy) onJoin(parsed); }}>
        <label htmlFor="duel-code" className={styles.codeLabel}>Room code</label>
        <input id="duel-code" className={styles.code} value={code} maxLength={ROOM_CODE_LENGTH} autoComplete="off" autoCapitalize="characters" spellCheck={false} data-duel-code-input
          onChange={e => setCode(e.target.value.toUpperCase().split('').filter(c => ROOM_CODE_ALPHABET.includes(c)).join(''))} placeholder={ROOM_CODE_ALPHABET.slice(0, ROOM_CODE_LENGTH)} />
        <Button type="submit" disabled={!parsed || st.busy} data-action="duel-join">Join</Button>
      </form>
      <p className={styles.error} role="alert" data-duel-error>{st.busy ? 'Connecting…' : st.error}</p>
      <div className={styles.row}><Button onActivate={onBack} data-action="duel-back">Title</Button></div>
    </div>
  );
}

function PlayerCard({ p, you }: { p: PlayerView | undefined; you: boolean }) {
  if (!p) return <li className={styles.player} data-player-empty><span className={styles.waiting}>Waiting for a second player…</span></li>;
  return (
    <li className={styles.player} data-player={p.side}>
      <WizardFace className={styles.pface} look={p.look} />
      <span className={styles.pname}>{p.name}{you ? ' (you)' : ''}</span>
      <span className={p.ready ? styles.ready : styles.notReady} data-ready={p.ready}>{p.ready ? 'READY' : 'not ready'}</span>
    </li>
  );
}

function Lobby({ st, onReady, onLeave }: { st: DuelState; onReady: (on: boolean) => void; onLeave: () => void }) {
  const me = st.players.find(p => p.side === st.you);
  const foe = st.players.find(p => p.side !== st.you);
  return (
    <div className={styles.menu}>
      <h1 className={styles.h1}>Room <span className={styles.roomCode} data-room-code>{st.code}</span></h1>
      <p className={styles.lead} role="status" aria-live="polite" data-lobby-status>
        {foe ? (me?.ready ? `Waiting for ${foe.name} to be ready.` : `${foe.name} has joined. Press Ready when you are.`) : 'Give this code to your friend. They choose Private duel, then Join.'}
      </p>
      <ul className={styles.players}>
        <PlayerCard p={me} you />
        <PlayerCard p={foe} you={false} />
      </ul>
      <p className={styles.sub}>Duels never pause: once both of you are ready, a 3 second countdown starts and the clock runs even if you look away.</p>
      <div className={styles.row}>
        <Button variant="primary" autoFocus disabled={!foe} aria-pressed={me?.ready ?? false} onActivate={() => onReady(!(me?.ready ?? false))} data-action="duel-ready">{me?.ready ? 'Not ready' : 'Ready'}</Button>
        <Button variant="danger" onActivate={onLeave} data-action="duel-leave-room">Leave room</Button>
      </div>
      {st.notice ? <p className={styles.error} role="alert">{st.notice}</p> : null}
    </div>
  );
}

function Countdown({ st, onLeave }: { st: DuelState; onLeave: () => void }) {
  const start = st.start as StartMsg;
  const [now, setNow] = useState(performance.now());
  useEffect(() => { const id = window.setInterval(() => setNow(performance.now()), 100); return () => window.clearInterval(id); }, []);
  const left = Math.max(0, Math.ceil((start.countdownMs - (now - st.startedAt)) / 1000));
  const foe = other(start.you);
  return (
    <div className={styles.menu}>
      <h1 className={styles.h1}>{start.names[start.you]} against {start.names[foe]}</h1>
      <p className={styles.big} role="status" aria-live="polite" data-countdown>{left > 0 ? `Starts in ${left}` : 'Begin'}</p>
      <ul className={styles.briefing}>
        <li>1, 2 or 3 chooses a spell. Type it exactly. A finished spell crosses the lane.</li>
        <li>Spells that meet in the lane clash: the weaker one is cancelled and the stronger one loses that much.</li>
        <li>Every third finished spell sends a curse and every fourth a word jinx. Wrong keys cost Spirit and charge your rival.</li>
        <li>Break the rival ward (0 Spirit), then type the final seal exactly. It wins when it arrives.</li>
        <li>The duel never pauses.</li>
      </ul>
      <div className={styles.row}><Button variant="danger" onActivate={onLeave} data-action="duel-leave-room">Leave</Button></div>
    </div>
  );
}

function Closed({ st, onMenu, onTitle }: { st: DuelState; onMenu: () => void; onTitle: (a: { origin: 'key' | 'pointer'; repeat: boolean }) => void }) {
  return (
    <div className={styles.menu}>
      <h1 className={styles.h1}>Duel closed</h1>
      <p className={styles.lead} role="status" data-duel-closed>{st.notice || 'The room is closed.'}</p>
      <div className={styles.row}>
        <Button variant="primary" autoFocus onActivate={onMenu} data-action="duel-again">New room</Button>
        <Button onActivate={onTitle} data-action="duel-back">Title</Button>
      </div>
    </div>
  );
}

function Result({ st, onReady, onLeave, onMenu }: { st: DuelState; onReady: (on: boolean) => void; onLeave: (a: { origin: 'key' | 'pointer'; repeat: boolean }) => void; onMenu: () => void }) {
  const end = st.end as EndMsg;
  const you = end.you;
  const names = st.start?.names ?? { a: 'Side A', b: 'Side B' };
  const won = end.winner === you;
  const headline = end.winner === null ? 'No winner' : won ? 'You won the duel' : `${names[end.winner]} won the duel`;
  const me = st.players.find(p => p.side === you);
  const foe = st.players.find(p => p.side !== you);
  const rematch = end.reason === 'seal';
  // v4: one identity-neutral finale per real server result (reason 'seal' with a winner), then the plain result.
  const [finaleFor, setFinaleFor] = useState<EndMsg | null>(null);
  const finaleKind = duelFinaleKind(end);
  const row = (label: string, f: (s: EndMsg['stats']['a']) => string) => (
    <tr><th scope="row">{label}</th><td data-stat-you>{f(end.stats[you])}</td><td data-stat-foe>{f(end.stats[other(you)])}</td></tr>
  );
  if (finaleKind && finaleFor !== end && me && foe) {
    const defeated = finaleKind === 'duel-won' ? foe : me;
    return <DuelFinaleView kind={finaleKind} defeated={{ look: defeated.look, name: defeated.name }} onDone={() => setFinaleFor(end)} />;
  }
  return (
    <div className={styles.menu}>
      <h1 className={styles.h1} data-duel-result={won ? 'won' : end.winner === null ? 'none' : 'lost'}>{headline}</h1>
      <p className={styles.lead} role="status" aria-live="polite" data-duel-reason={end.reason}>{end.text}</p>
      {end.reason === 'seal' ? (
        <table className={styles.stats}>
          <thead><tr><th scope="col">Match, {end.seconds.toFixed(0)} seconds</th><th scope="col">{names[you]} (you)</th><th scope="col">{names[other(you)]}</th></tr></thead>
          <tbody>{row('Accuracy', s => `${s.accuracy.toFixed(0)}%`)}{row('Mistakes', s => String(s.mistakes))}{row('Words', s => String(s.words))}{row('Pace (WPM)', s => String(Math.round(s.wpm)))}</tbody>
        </table>
      ) : null}
      {rematch ? <p className={styles.sub} role="status" data-rematch-status>{me?.ready ? (foe?.ready ? 'Starting…' : `Waiting for ${foe?.name ?? 'your opponent'} to press Ready for a rematch.`) : foe?.ready ? `${foe.name} wants a rematch.` : 'Same room, new seed, full Spirit.'}</p> : null}
      <div className={styles.row}>
        {rematch ? <Button variant="primary" autoFocus aria-pressed={me?.ready ?? false} onActivate={() => onReady(!(me?.ready ?? false))} data-action="duel-rematch">{me?.ready ? 'Cancel rematch' : 'Rematch'}</Button>
          : <Button variant="primary" autoFocus onActivate={onMenu} data-action="duel-again">New room</Button>}
        <Button onActivate={onLeave} data-action="duel-back">Leave to title</Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the battle

function footerHint(a: SideState, locked: boolean): string {
  if (locked && a.stage === 'done') return 'Your ward is broken. Defend curses and wait for the final seal.';
  if (a.curse) return a.curse.kind === 'bones' || a.curse.kind === 'storm' ? 'Press the keys shown, in order. The duel does not pause.' : 'Type the word shown. Backspace fixes. The duel does not pause.';
  switch (a.stage) {
    case 'choose': return '1 2 3 choose a spell · Shift+Enter Soulfire when full · Esc: leave menu (the duel keeps running)';
    case 'seal-flight': return 'The seal is flying. If it is countered, cast it again.';
    default: return 'Type the spell · Backspace fixes · Esc: leave menu (the duel keeps running)';
  }
}
const nativeControl = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null;
  if (!el?.tagName) return false;
  if (el.hasAttribute('data-typing')) return false;
  return ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(el.tagName) || el.isContentEditable;
};

function DuelBattle({ snap, start, notice, onIntent, onLeave }: { snap: Snapshot; start: StartMsg; notice: string; onIntent: (b: IntentBody) => void; onLeave: () => void }) {
  const app = useApp();
  const b = useMemo(() => toBattle(snap, start.names), [snap, start.names]);
  const a = b.sides.a;
  const foe = snap.foe;
  const v = snap.you;
  const myLook = start.looks[v];
  const foeLook = start.looks[other(v)];
  const names = b.config.names;
  const inputRef = useRef<HTMLInputElement>(null);
  const stripRef = useRef<Strip | null>(null);
  stripRef.current = nextStrip(stripRef.current, b.events, b.time);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [away, setAway] = useState(false);
  const snapRef = useRef(snap);
  snapRef.current = snap;

  // Duel sound (v3): each new event plays once through the shared audio director. The opponent is another wizard
  // (foe: 'wizard'), so both sides use the player attack/hit family and no boss voice ever plays. Events are already
  // flipped so side 'a' is this viewer. `boss` is required by the director type but unused when foe is 'wizard'.
  const lastSoundId = useRef(-1);
  useEffect(() => {
    const fresh = b.events.filter(e => e.id > lastSoundId.current);
    if (!fresh.length) return;
    lastSoundId.current = Math.max(...fresh.map(e => e.id));
    for (const ev of fresh) {
      // v7: the duel's final seal is the Devil chapter's seal text, so the viewer's own seal recites that line.
      for (const act of actionsFor(ev, { boss: 'devil', voice: app.wizard.voice, foe: 'wizard', chapter: b.config.chapter })) {
        if (act.t === 'cue') app.audio.playCue(act.key);
        else if (act.t === 'bark') app.audio.bark(act.key, act.cooldownMs);
        else if (act.t === 'seal') app.audio.playSeal(act.stem);
        else if (act.t === 'preload') app.audio.preloadVoice(act.stem);
        else app.audio.playVoice(act.key);
      }
    }
  }, [b.events, app.audio, app.wizard.voice]);

  // "You are away" is a notice only. The duel never pauses.
  useEffect(() => {
    const on = () => setAway(true);
    const off = () => setAway(document.hidden);
    const vis = () => setAway(document.hidden || !document.hasFocus());
    window.addEventListener('blur', on); window.addEventListener('focus', off); document.addEventListener('visibilitychange', vis);
    return () => { window.removeEventListener('blur', on); window.removeEventListener('focus', off); document.removeEventListener('visibilitychange', vis); };
  }, []);

  useEffect(() => { if (!leaveOpen) inputRef.current?.focus({ preventScroll: true }); }, [a.stage, a.curse?.kind, leaveOpen]);

  const choose = useCallback((n: number) => { onIntent({ kind: 'choose', n }); inputRef.current?.focus({ preventScroll: true }); }, [onIntent]);
  const ultimate = useCallback(() => { onIntent({ kind: 'ultimate' }); inputRef.current?.focus({ preventScroll: true }); }, [onIntent]);
  const curseKey = useCallback((key: string) => { onIntent({ kind: 'key', key }); }, [onIntent]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (nativeControl(e.target)) return;
      const cur = snapRef.current;
      if (cur.phase === 'won') return;
      const act = keyToAction(e, { side: 'a', stage: cur.me.stage, curseActive: Boolean(cur.me.curse) });
      if (!act) return;
      if (act.kind === 'escape') { e.preventDefault(); if (!e.repeat) setLeaveOpen(true); return; }
      const i = act.intent;
      if (act.preventDefault) e.preventDefault();
      if (i.t === 'key') onIntent({ kind: 'key', key: i.key });
      else if (i.t === 'choose') onIntent({ kind: 'choose', n: i.n });
      else if (i.t === 'ultimate') onIntent({ kind: 'ultimate' });
      // A plain Enter is not a duel action (there is no memory ward in a duel).
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onIntent]);

  const shake = [...b.events].reverse().find(e => (e.kind === 'typo' || e.kind === 'curse-reset') && e.side === 'a');
  const shakeKey = shake && b.time - shake.at < 0.4 ? shake.id : 0;
  const locked = !canLaunchOrdinary(b, 'a');
  const ultReady = a.charge >= BALANCE.ultimate.cost && !locked;
  const defending = Boolean(a.curse) || Boolean(a.jinx);
  const route = a.task ? `${a.task.name}  ➜  TARGET: ${names.b}` : a.stage === 'choose' ? `Choose a spell to cast at ${names.b}` : '';

  let primary;
  if (a.curse) primary = <CursePanel b={b} onKey={curseKey} />;
  else if ((a.stage === 'cast' || a.stage === 'final') && a.task) primary = <CastPanel b={b} assist={app.settings.typoAssist} />;
  else if (a.stage === 'choose' && !locked) primary = <Hand b={b} onChoose={choose} />;
  else if (locked && a.stage === 'done') {
    primary = (
      <div className={styles.flight} data-region="ward-broken" data-ward-broken>
        <p>Your ward is broken. Defend and wait.</p>
        <p className={styles.sub}>You cannot cast new spells or Soulfire now. Spells already flying still land, and you can still break curses. {names.b} must finish the final seal, and it can still be countered.</p>
      </div>
    );
  } else primary = <div className={styles.flight} data-region="flight"><p>Your final seal is crossing the lane.</p><p className={styles.sub}>If it is countered, you cast it again. If it arrives, the contract breaks.</p></div>;

  const foeStatus = foe.wardBroken ? 'Ward broken. Your seal is open.'
    : foe.curse ? `Fighting a ${foe.curse.kind} curse` : foe.jinx ? 'Fighting a word jinx'
    : foe.task ? `Casting ${foe.task.name}` : foe.stage === 'seal-flight' ? 'Final seal in flight' : 'Choosing a spell';

  return (
    <div className={styles.battle} data-battle data-duel-battle data-phase={snap.phase} data-stage={a.stage} data-you={v}>
      <header className={hud.hud} data-region="hud">
        <div className={hud.side}>
          <WizardFace className={hud.face} look={myLook} panic={a.panicLeft > 0} />
          <div className={hud.col}>
            {/* v7 batch 4: both seats show the server's recent pace (0 until real typing). */}
            <span className={hud.name}>{names.a} (you)<span className={hud.pace} data-pace="a"> · {Math.round(effectivePace(b, 'a').wpm)} WPM now</span></span>
            <Meter value={a.spirit} max={BALANCE.maxSpirit} label="Spirit" tone="spirit" />
          </div>
        </div>
        <div className={hud.center}>
          <div className={hud.bars}>
            <Meter value={foe.task ? foe.task.typedCount : 0} max={foe.task ? Math.max(1, foe.task.length) : 1} label={foeStatus} tone="cast" showNumber={false} />
            <Meter value={a.charge} max={BALANCE.ultimate.cost} label="Soulfire" tone="ult" suffix="%" />
          </div>
          <Button variant={ultReady ? 'primary' : 'ghost'} disabled={!ultReady || snap.phase !== 'playing'} onActivate={ultimate} data-action="ultimate" aria-label="Soulfire Convergence, Shift plus Enter">
            <span className={hud.ultText}>Soulfire<small>Shift+Enter</small></span>
          </Button>
        </div>
        <div className={`${hud.side} ${hud.foe}`}>
          <div className={hud.col}>
            <span className={hud.name} data-foe-name>{names.b}<span className={hud.pace} data-pace="b"> · {Math.round(effectivePace(b, 'b').wpm)} WPM now</span></span>
            <Meter value={foe.spirit} max={BALANCE.maxSpirit} label="Spirit" tone="foe" />
          </div>
          <WizardFace className={hud.face} look={foeLook} panic={foe.panic} />
        </div>
      </header>
      <section className={`${stage.stage} ${styles.stage}`} data-region="stage">
        <div className={stage.actor} data-role="you">
          <span className={`${stage.chip} ${defending ? stage.defend : ''}`}>{defending ? '🛡 DEFEND' : 'YOU'}</span>
          <CastNote side="a" caption={castCaption(b, 'a')} />
          <WizardSvg className={stage.art} look={myLook} pose={poseOf(actorPose(b, 'a'))} panic={a.panicLeft > 0} title={names.a} />
        </div>
        <div className={stage.mid}>
          <p className={stage.route} data-route>{route}</p>
          <Lane b={b} />
        </div>
        <div className={stage.actor} data-role="target">
          <span className={`${stage.chip} ${stage.target}`}>◎ TARGET: {names.b}</span>
          {/* v6: the opponent's pose and pop-up come from the public snapshot (stage, task name, panic, events) only. */}
          <CastNote side="b" caption={castCaption(b, 'b')} />
          <WizardSvg className={stage.art} look={foeLook} pose={poseOf(actorPose(b, 'b'))} panic={foe.panic} flip title={names.b} />
        </div>
      </section>
      <section className={styles.primary} data-region="primary">{primary}</section>
      {b.phase === 'cutin' ? <div className={styles.cutinWrap}><Cutin look={b.cutin?.side === 'a' ? myLook : foeLook} name={b.cutin?.side === 'a' ? names.a : names.b} left={b.cutin?.left} reduced={app.reduced} /></div> : null}
      <TypingStrip b={b} strip={stripRef.current} inputRef={inputRef} shakeKey={shakeKey} />
      <footer className={styles.footer} data-region="footer">
        <span className={styles.footText}>{away ? 'You are away. The duel keeps running. ' : ''}{notice ? `${notice} ` : ''}{footerHint(a, locked)}</span>
        <Button variant="danger" onActivate={() => setLeaveOpen(true)} data-action="duel-leave">Leave duel</Button>
      </footer>
      {away ? <p className={styles.away} role="status" data-away>You are away. The duel keeps running.</p> : null}
      {leaveOpen ? (
        <Dialog title="Leave this duel?" id="duel-leave" onEscape={() => setLeaveOpen(false)} restoreTo={inputRef}>
          <p>The duel does not pause while you decide. If you leave, {names.b} wins and the room closes.</p>
          <div className="dlg-actions">
            <Button variant="primary" data-autofocus onActivate={() => setLeaveOpen(false)} data-action="duel-stay">Stay and fight</Button>
            <Button variant="danger" onActivate={onLeave} data-action="duel-leave-confirm">Leave duel</Button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
