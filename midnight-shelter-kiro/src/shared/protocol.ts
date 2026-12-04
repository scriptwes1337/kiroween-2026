// Private duel wire protocol. Pure TypeScript: no DOM, no Node API, no timers. Used by the server
// (server/duels.ts) to validate every client frame and by the client transport (src/services/net.ts).
// Clients send intents only. The server owns sides, seeds, timing, Spirit, hands, buffers and results.
import type { CurseKind, EventKind, PacketKind, Stage } from './engine/types.ts';

export const PROTOCOL_VERSION = 1;
export const WS_PATH = '/ws';
/** Hard limit for one frame in bytes (UTF-8). Larger frames are never parsed. */
export const MAX_FRAME_BYTES = 2048;
/** No I, L, O, 0 or 1, so a code read aloud or from a screen is unambiguous. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** 31^6 is about 887 million codes, drawn with crypto.randomInt on the server. */
export const ROOM_CODE_LENGTH = 6;
export const NAME_MAX = 20;
export const MAX_SEQ = 2_147_483_647;
export const CHOICE_COUNT = 3;

// Appearance enums. Same values as the profile in src/services/storage.ts (tests/protocol.test.ts checks
// they have not drifted). Duplicated on purpose: shared code does not import from services.
export const LOOK_ENUMS = {
  skin: ['porcelain', 'sand', 'bronze', 'umber', 'ebony', 'rose'],
  hairStyle: ['short', 'curls', 'braids', 'long', 'shaved'],
  hairColor: ['black', 'brown', 'silver', 'copper', 'gold', 'violet'],
  height: ['short', 'average', 'tall'],
  build: ['slender', 'average', 'broad'],
  robe: ['oxblood', 'ink', 'bone', 'forest'],
  staff: ['ember', 'moon', 'thorn'],
  gear: ['none', 'circlet', 'hood', 'pauldron'],
} as const;
export type LookBaseKey = keyof typeof LOOK_ENUMS;
/** The eight drawn-wizard appearance keys (required on the wire). */
export const LOOK_BASE_KEYS = Object.keys(LOOK_ENUMS) as LookBaseKey[];
// v3 avatar fields (additive). Optional on the wire so an older client's payload stays valid; parseLook fills them in.
export const AVATAR_MODES = ['painted', 'custom'] as const;
export const PORTRAITS = ['ember', 'rowan', 'ash', 'morrow'] as const;
export type AvatarModeId = (typeof AVATAR_MODES)[number];
export type PortraitId = (typeof PORTRAITS)[number];
/** Defaults for a payload that does not carry the v3 fields: the drawn ("custom") wizard, so an old look renders as before. */
export const WIRE_AVATAR_DEFAULTS = { avatarMode: 'custom', portrait: 'ember' } as const;
/** Every appearance key a client may send: the eight base keys plus avatarMode and portrait. Nothing else (no free text). */
export const LOOK_KEYS = [...LOOK_BASE_KEYS, 'avatarMode', 'portrait'] as const;
export type LookKey = (typeof LOOK_KEYS)[number];
export type Look = { [K in LookBaseKey]: (typeof LOOK_ENUMS)[K][number] } & { avatarMode?: AvatarModeId; portrait?: PortraitId };

export type Side = 'a' | 'b';
export type RoomPhase = 'lobby' | 'countdown' | 'playing' | 'ended';

// ---------------------------------------------------------------- client to server

export type KeyName = string;
export type IntentBody =
  | { kind: 'key'; key: KeyName }
  | { kind: 'choose'; n: number }
  | { kind: 'peek' }
  | { kind: 'ultimate' }
  | { kind: 'confirm' };
export type IntentKind = IntentBody['kind'];

export type ClientMessage =
  | { t: 'create'; name: string; look: Look }
  | { t: 'join'; code: string; name: string; look: Look }
  | { t: 'ready'; on: boolean }
  | ({ t: 'intent'; seq: number } & IntentBody)
  | { t: 'leave' };

// ---------------------------------------------------------------- server to client

export type ErrorCode =
  | 'bad-json' | 'bad-frame' | 'too-large' | 'unknown-type' | 'bad-field' | 'phase'
  | 'not-found' | 'full' | 'busy' | 'already-in-room' | 'no-room' | 'rate-limit';

export interface PlayerView { side: Side; name: string; look: Look; ready: boolean }

export interface CardView { id: string; name: string; text: string; stars: number; power: number; heal: number }
export interface TaskView { kind: 'cast' | 'memory' | 'final'; cardId: string; name: string; text: string; typed: string; wrong: string; stars: number; damage: number; heal: number }
export interface CurseView {
  kind: CurseKind; phase: 'telegraph' | 'active'; telegraphLeft: number; timeLeft: number;
  shown: string; target: string; typed: string; wrong: string; keys: string[]; index: number; names: string[]; cleared: string[]; restarts: number;
}
export interface JinxView { left: number; resisted: boolean; original: string; replacement: string; wordIndex: number }
export interface LedgerView { attempts: number; correct: number; mistakes: number; words: number }

/** Everything the owner of a side may see about itself. */
export interface SelfView {
  spirit: number; charge: number; stage: Stage; wardBroken: boolean; panic: boolean;
  hand: CardView[]; task: TaskView | null; curse: CurseView | null; jinx: JinxView | null;
  jinxNote: { original: string; replacement: string; wordIndex: number } | null;
  ledger: LedgerView; accuracy: number; wpm: number;
  /** v7: derived recent pace (correct keys in the last 10 s of battle time); zero before any input. */
  pace?: PaceAggregate;
}
/** v7: a public aggregate only: no key times, no typed text. Duels never pause; cut-in time is not battle time. */
export interface PaceAggregate { wpm: number; accuracy: number; spanSeconds: number; keys: number }
/** What the opponent may see: progress, never typed text, hand or curse answers. */
export interface FoeView {
  spirit: number; charge: number; stage: Stage; wardBroken: boolean; panic: boolean;
  task: { kind: 'cast' | 'memory' | 'final'; cardId: string; name: string; stars: number; typedCount: number; length: number } | null;
  curse: { kind: CurseKind; phase: 'telegraph' | 'active' } | null;
  jinx: boolean; accuracy: number;
  pace?: PaceAggregate;
}
export interface PacketView { id: number; from: Side; kind: PacketKind; damage: number; pos: number; curse?: CurseKind; finisher?: boolean }
/** `spell` (v6, optional): the public spell name on 'prepare' and 'launch' events, already visible in `text`. */
export interface EventView { id: number; at: number; kind: EventKind; side?: Side; target?: Side; amount?: number; text: string; spell?: string }

export interface Snapshot {
  t: 'snap';
  /** Server snapshot counter, increases by one per snapshot sent to this client. */
  n: number;
  /** Highest intent seq of this client that the server has accepted. */
  ack: number;
  you: Side;
  /** Engine seconds since the match began. */
  time: number;
  phase: 'playing' | 'cutin' | 'won';
  cutin: { side: Side; left: number } | null;
  me: SelfView;
  foe: FoeView;
  lane: PacketView[];
  events: EventView[];
}

export type EndReason = 'seal' | 'opponent-left' | 'idle';
export interface PlayerStats { accuracy: number; mistakes: number; words: number; wpm: number }
export type ServerMessage =
  | { t: 'room'; v: typeof PROTOCOL_VERSION; code: string; you: Side; phase: RoomPhase; players: PlayerView[] }
  | { t: 'start'; you: Side; countdownMs: number; names: Record<Side, string>; looks: Record<Side, Look> }
  | Snapshot
  | { t: 'end'; you: Side; winner: Side | null; reason: EndReason; text: string; stats: Record<Side, PlayerStats>; seconds: number }
  | { t: 'closed'; reason: 'opponent-left' | 'idle' | 'server-closing' | 'host-left' }
  | { t: 'error'; code: ErrorCode; text: string };

// ---------------------------------------------------------------- validation

export type Parsed<T> = { ok: true; value: T } | { ok: false; code: ErrorCode; text: string };
const fail = (code: ErrorCode, text: string): { ok: false; code: ErrorCode; text: string } => ({ ok: false, code, text });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function exactKeys(o: Record<string, unknown>, allowed: readonly string[]): string | null {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) return k;
  for (const k of allowed) if (!Object.prototype.hasOwnProperty.call(o, k)) return `missing ${k}`;
  return null;
}

/** Control characters become spaces, runs of spaces collapse, the result is trimmed. */
export function cleanName(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > NAME_MAX * 4) return null;
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length < 1 || t.length > NAME_MAX) return null;
  return t;
}

export function parseCode(v: unknown): string | null {
  if (typeof v !== 'string' || v.length !== ROOM_CODE_LENGTH || !/^[A-Za-z0-9]+$/.test(v)) return null; // ASCII only: no case-folding surprises
  const c = v.toUpperCase();
  for (const ch of c) if (!ROOM_CODE_ALPHABET.includes(ch)) return null;
  return c;
}

/**
 * Validates an appearance. The eight base keys are required; avatarMode and portrait are optional enums (an older
 * client omits them) and are always present in the result, defaulting to the drawn wizard. Any other key, a wrong
 * type, an unknown value, a URL or any free text is rejected.
 */
export function parseLook(v: unknown): Look | null {
  if (!isObj(v)) return null;
  for (const k of Object.keys(v)) if (!(LOOK_KEYS as readonly string[]).includes(k)) return null;
  const out: Record<string, string> = {};
  for (const k of LOOK_BASE_KEYS) {
    const val = v[k];
    if (typeof val !== 'string' || !(LOOK_ENUMS[k] as readonly string[]).includes(val)) return null;
    out[k] = val;
  }
  for (const [k, list] of [['avatarMode', AVATAR_MODES], ['portrait', PORTRAITS]] as const) {
    const val = v[k];
    if (val === undefined) { out[k] = WIRE_AVATAR_DEFAULTS[k]; continue; }
    if (typeof val !== 'string' || !(list as readonly string[]).includes(val)) return null;
    out[k] = val;
  }
  return out as unknown as Look;
}

/**
 * v7 batch 4: the wire look of a full wizard record. Only the LOOK_KEYS are taken (name, pronouns, bio and voice never
 * leave), then the strict parseLook validates them; unknown fields in a client frame are still rejected by parseLook.
 * Null if the projected values are not valid appearance enums.
 */
export function projectLook(w: Readonly<Record<string, unknown>>): Look | null {
  const picked: Record<string, unknown> = {};
  for (const k of LOOK_KEYS) if (w[k] !== undefined) picked[k] = w[k];
  return parseLook(picked);
}

/** Client side: a look from the server that is missing or invalid is shown as `fallback` (the fixed hero), never crashing. */
export function safeWireLook(v: unknown, fallback: Look): Look { return parseLook(v) ?? fallback; }

/** A playable key: one printable ASCII character, Backspace or an arrow key (storm curse). */
export const ARROW_KEYS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'] as const;
export function isIntentKey(k: unknown): k is string {
  if (typeof k !== 'string') return false;
  if (k.length === 1) { const c = k.charCodeAt(0); return c >= 32 && c <= 126; }
  return k === 'Backspace' || (ARROW_KEYS as readonly string[]).includes(k);
}

export function validateClientMessage(v: unknown): Parsed<ClientMessage> {
  if (!isObj(v)) return fail('bad-frame', 'Frame must be a JSON object.');
  const t = v.t;
  if (typeof t !== 'string') return fail('bad-frame', 'Missing message type.');
  switch (t) {
    case 'create': {
      const bad = exactKeys(v, ['t', 'name', 'look']);
      if (bad) return fail('bad-field', 'Unexpected or missing field.');
      const name = cleanName(v.name);
      const look = parseLook(v.look);
      if (name === null) return fail('bad-field', `Name must be 1 to ${NAME_MAX} characters.`);
      if (!look) return fail('bad-field', 'Appearance must use the allowed values only.');
      return { ok: true, value: { t, name, look } };
    }
    case 'join': {
      const bad = exactKeys(v, ['t', 'code', 'name', 'look']);
      if (bad) return fail('bad-field', 'Unexpected or missing field.');
      const code = parseCode(v.code);
      const name = cleanName(v.name);
      const look = parseLook(v.look);
      if (code === null) return fail('bad-field', `Room code is ${ROOM_CODE_LENGTH} characters.`);
      if (name === null) return fail('bad-field', `Name must be 1 to ${NAME_MAX} characters.`);
      if (!look) return fail('bad-field', 'Appearance must use the allowed values only.');
      return { ok: true, value: { t, code, name, look } };
    }
    case 'ready': {
      const bad = exactKeys(v, ['t', 'on']);
      if (bad) return fail('bad-field', 'Unexpected or missing field.');
      if (typeof v.on !== 'boolean') return fail('bad-field', 'ready.on must be true or false.');
      return { ok: true, value: { t, on: v.on } };
    }
    case 'leave': {
      const bad = exactKeys(v, ['t']);
      if (bad) return fail('bad-field', 'Unexpected or missing field.');
      return { ok: true, value: { t } };
    }
    case 'intent': {
      const kind = v.kind;
      const seq = v.seq;
      if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 0 || seq > MAX_SEQ) return fail('bad-field', 'seq must be an integer from 0 to 2147483647.');
      if (kind === 'key') {
        const bad = exactKeys(v, ['t', 'seq', 'kind', 'key']);
        if (bad) return fail('bad-field', 'Unexpected or missing field.');
        if (!isIntentKey(v.key)) return fail('bad-field', 'Not a playable key.');
        return { ok: true, value: { t, seq, kind, key: v.key } };
      }
      if (kind === 'choose') {
        const bad = exactKeys(v, ['t', 'seq', 'kind', 'n']);
        if (bad) return fail('bad-field', 'Unexpected or missing field.');
        if (typeof v.n !== 'number' || !Number.isInteger(v.n) || v.n < 1 || v.n > CHOICE_COUNT) return fail('bad-field', `n must be 1 to ${CHOICE_COUNT}.`);
        return { ok: true, value: { t, seq, kind, n: v.n } };
      }
      if (kind === 'peek' || kind === 'ultimate' || kind === 'confirm') {
        const bad = exactKeys(v, ['t', 'seq', 'kind']);
        if (bad) return fail('bad-field', 'Unexpected or missing field.');
        return { ok: true, value: { t, seq, kind } };
      }
      return fail('unknown-type', 'Unknown intent kind.');
    }
    default:
      return fail('unknown-type', 'Unknown message type.');
  }
}

/** Parse one raw text frame from a client. Never throws. */
export function parseClientFrame(raw: string): Parsed<ClientMessage> {
  if (typeof raw !== 'string') return fail('bad-frame', 'Frames must be text.');
  if (new TextEncoder().encode(raw).length > MAX_FRAME_BYTES) return fail('too-large', `Frames are limited to ${MAX_FRAME_BYTES} bytes.`);
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return fail('bad-json', 'Frame is not valid JSON.'); }
  return validateClientMessage(v);
}

const SERVER_TYPES = ['room', 'start', 'snap', 'end', 'closed', 'error'] as const;
/** Light client-side check of a server frame: valid JSON object with a known type. The server is trusted for the rest. */
export function parseServerFrame(raw: string): ServerMessage | null {
  if (typeof raw !== 'string' || raw.length > 64 * 1024) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (isObj(v) && typeof v.t === 'string' && (SERVER_TYPES as readonly string[]).includes(v.t)) return v as unknown as ServerMessage;
  } catch { /* fall through */ }
  return null;
}

export const encode = (m: ClientMessage | ServerMessage): string => JSON.stringify(m);
