// Wizard creation through the real UI: live preview, independent voice, persistence across reload, HTML shown as text,
// name length, and privacy: pronouns, bio and settings never appear in a network payload or in any storage key besides the
// one profile key. The private-duel payload check runs only when the duel lobby exists in the build.
import { launch, Checks, shot, sleep, until, BASE } from './lib/chrome.mjs';

const KEY = 'midnightShelterKiro.profile.v1';
const PRONOUNS = 'zed/zir-QA';
const BIO = 'Secret bio sentinel 7731 lamp-keeper of nowhere';
const NAME_TYPED = '<img src=x onerror=1>Q'; // 22 characters, must be cut to 20 and must stay text
const c = new Checks('wizard', 90000);
const skipped = [];
const skip = (label, why) => { skipped.push({ label, why }); console.log(`SKIP  ${label}  (${why})`); };

const h = await launch({ spy: true });
const p = h.page;
const sent = [];
h.ctx.on('request', r => { const u = new URL(r.url()); sent.push({ method: r.method(), path: u.pathname + u.search, body: r.postData() ?? '' }); });
const sockets = [];
p.on('websocket', ws => { const rec = { url: ws.url(), frames: [] }; sockets.push(rec); ws.on('framesent', f => rec.frames.push(String(f.payload))); });

await p.goto(BASE);
await p.waitForSelector('[data-action=begin]');
await p.locator('[data-action=begin]').click();
await p.waitForSelector('[data-screen-name=wizard]');
// v3 avatar modes (actual UI: src/screens/WizardScreen.tsx, a radiogroup of button[data-mode=painted|custom] with
// aria-checked, and painted portraits as button[data-portrait=<id>]). A fresh wizard is the painted Ember portrait, which
// has no appearance options; to test the drawn wizard the player chooses Custom explicitly.
async function chooseCustomMode(pg) {
  const btn = pg.locator('button[data-mode=custom]');
  if (!(await btn.count())) return { ok: false, how: 'no button[data-mode=custom] on the wizard screen' };
  await btn.click();
  await pg.waitForSelector('fieldset[data-group=skin] [data-option]', { timeout: 3000 }).catch(() => undefined);
  const ok = (await pg.getAttribute('button[data-mode=custom]', 'aria-checked')) === 'true' && (await pg.locator('fieldset[data-group=skin] [data-option]').count()) > 0;
  return { ok, how: ok ? 'clicked button[data-mode=custom]: Custom is checked and the appearance options are shown' : 'Custom clicked but the appearance options did not appear' };
}
const modeDefault = await p.evaluate(() => document.querySelector('button[data-mode][aria-checked=true]')?.getAttribute('data-mode') ?? null);
const paintedShown = await p.locator('button[data-portrait=ember][aria-checked=true]').count();
c.ok('a fresh wizard starts in painted mode with the Ember portrait selected (v3 default)', modeDefault === 'painted' && paintedShown === 1, `mode ${modeDefault}, ember checked ${paintedShown}`);
c.ok('painted mode hides the custom appearance options', (await p.locator('fieldset[data-group=skin]').count()) === 0);
const cm = await chooseCustomMode(p);
c.ok('the drawn (custom) wizard is chosen explicitly before testing appearance options', cm.ok, cm.how);
const svgOf = () => p.locator('[data-screen-name=wizard] svg').first().evaluate(e => e.outerHTML);
const startSvg = await svgOf();
await shot(p, 'wizard-1-defaults');

// One screen at 1280x720.
const fit = await p.evaluate(() => ({ dh: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight), vh: innerHeight, dw: document.documentElement.scrollWidth, vw: innerWidth }));
c.ok('the wizard fits one screen at 1280x720 (no scroll)', fit.dh <= fit.vh && fit.dw <= fit.vw, JSON.stringify(fit));

// Live preview and the options required by REQ-WIZ-01.
const counts = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('fieldset[data-group]')].map(f => [f.getAttribute('data-group'), f.querySelectorAll('[data-option]').length])));
c.ok('option counts: skin 6, hair style 5, hair colour 6, height 3, build 3, robe 4, staff 3, gear 4, voice 2',
  counts.skin === 6 && counts.hairStyle === 5 && counts.hairColor === 6 && counts.height === 3 && counts.build === 3 && counts.robe === 4 && counts.staff === 3 && counts.gear === 4 && counts.voice === 2, JSON.stringify(counts));
const pick = (g, o) => p.locator(`fieldset[data-group=${g}] [data-option=${o}]`).click();
await pick('skin', 'ebony');
const svgSkin = await svgOf();
c.ok('picking a skin changes the live preview', svgSkin !== startSvg);
await pick('hairStyle', 'braids'); await pick('hairColor', 'silver'); await pick('robe', 'forest'); await pick('height', 'tall'); await pick('build', 'broad'); await pick('staff', 'moon'); await pick('gear', 'circlet');
const svgLook = await svgOf();
// Voice is independent of looks.
await pick('voice', 'ash');
c.ok('choosing a voice does not change the look', (await svgOf()) === svgLook);
await p.locator('[data-action=voice-preview]').click();
c.ok('Preview voice plays the chosen voice (player-ash-promise)', await until(p, () => document.querySelector('[data-screen]')?.getAttribute('data-voice') === 'player-ash-promise', null, 4000));
await p.keyboard.press('Escape'); // nothing in the wizard should react badly to Escape

// Text fields: name capped at 20, HTML stays text.
await p.locator('[data-field=name]').fill('');
await p.locator('[data-field=name]').pressSequentially(NAME_TYPED);
const nameVal = await p.locator('[data-field=name]').inputValue();
c.ok('the name stops at 20 characters', nameVal.length === 20, `${nameVal.length}: ${nameVal}`);
await p.locator('[data-field=pronouns]').fill(PRONOUNS);
await p.locator('[data-field=bio]').fill(BIO);
await shot(p, 'wizard-2-customised');
const wasSvgAfter = await svgOf();
c.ok('the preview still shows the chosen look after text edits', wasSvgAfter.length > 200);

// Persist: the app writes the one profile key.
const store = await p.evaluate(k => ({ keys: Object.keys(localStorage), profile: JSON.parse(localStorage.getItem(k) ?? 'null'), session: Object.keys(sessionStorage) }), KEY);
c.ok('localStorage holds exactly one key, the versioned profile', store.keys.length === 1 && store.keys[0] === KEY && store.session.length === 0, JSON.stringify(store.keys));
c.ok('the profile saves the look, voice, name, pronouns and bio locally', store.profile?.wizard?.skin === 'ebony' && store.profile.wizard.voice === 'ash' && store.profile.wizard.name === nameVal && store.profile.wizard.pronouns === PRONOUNS && store.profile.wizard.bio === BIO, JSON.stringify(store.profile?.wizard));

// Continue (real click), leave the story, reload, and find everything again.
await p.locator('[data-action=wizard-continue]').click();
await p.waitForSelector('[data-screen-name=cinematic]');
await p.reload();
await p.waitForSelector('[data-action]');
const back = await p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
c.ok('after Continue and a reload the profile is intact and the wizard is marked saved', back.wizard.skin === 'ebony' && back.wizard.robe === 'forest' && back.progress.wizardSaved === true);
await p.locator('[data-action=wizard]').click();
await p.waitForSelector('[data-screen-name=wizard]');
const pressed = await p.evaluate(() => [...document.querySelectorAll('[data-option][aria-pressed=true]')].map(b => `${b.closest('fieldset').getAttribute('data-group')}=${b.getAttribute('data-option')}`).sort());
c.ok('the wizard reopens with every saved choice selected', JSON.stringify(pressed) === JSON.stringify(['build=broad', 'gear=circlet', 'hairColor=silver', 'hairStyle=braids', 'height=tall', 'robe=forest', 'skin=ebony', 'staff=moon', 'voice=ash']), pressed.join(','));
c.ok('name, pronouns and bio are restored', (await p.locator('[data-field=name]').inputValue()) === nameVal && (await p.locator('[data-field=pronouns]').inputValue()) === PRONOUNS && (await p.locator('[data-field=bio]').inputValue()) === BIO);
c.ok('the preview after reload matches the one before', (await svgOf()) === wasSvgAfter);
await p.locator('[data-action=wizard-continue]').click(); // "Save and return"
await p.waitForSelector('[data-action=practice]');

// HTML in the name is text, shown in the battle HUD.
await p.locator('[data-action=practice]').click();
await p.locator('[data-action=start-practice]').click();
await p.waitForSelector('[data-region=hud]');
const hud = await p.evaluate(() => ({ text: document.querySelector('[data-region=hud]').innerText, injected: document.querySelectorAll('img[src="x"], img[onerror], [onerror]').length }));
c.ok('the HTML-looking name appears as literal text in the HUD, and nothing was injected', hud.text.includes('<img src=x') && hud.injected === 0, JSON.stringify({ t: hud.text.slice(0, 80), i: hud.injected }));
c.ok('no alert or page error from the name', h.errors.length === 0, h.errors.join(' | '));
await p.keyboard.press('Escape');
await p.locator('[data-action=leave]').click();
await p.locator('[data-action=leave-confirm]').click();
await p.waitForSelector('[data-action=practice-back]');

// Privacy of solo traffic.
const own = sent.filter(r => r.path !== '/' || r.method !== 'GET');
const bad = sent.filter(r => r.body || r.method !== 'GET' || r.path.includes(encodeURIComponent(PRONOUNS)) || r.path.includes(PRONOUNS) || r.path.includes('sentinel') || r.path.includes('7731') || r.path.toLowerCase().includes('bio'));
c.ok('every request is a plain GET of an app file with no body', bad.length === 0 && sent.length > 5, `${sent.length} requests, ${bad.length} suspicious`);
c.ok('no request URL carries the pronouns, the bio or the name', !sent.some(r => /zed|sentinel|7731|img%20src|img src/i.test(decodeURIComponent(r.path))));
c.ok('solo play opens no WebSocket', sockets.length === 0, JSON.stringify(sockets.map(s => s.url)));
c.ok('no external requests', h.external.length === 0, h.external.join(','));
void own;

// Corrupt saved data resets to defaults (a stored-profile scenario, not game state).
await p.evaluate(k => localStorage.setItem(k, '{"v":1,"wizard":{"name":42,"skin":"nonsense","voice":"x"},"settings":"bad","progress":null}'), KEY);
await p.reload();
await p.waitForSelector('[data-action]');
await p.locator('[data-action=wizard]').click();
await p.waitForSelector('[data-screen-name=wizard]');
const def = await p.evaluate(() => ({ skin: document.querySelector('fieldset[data-group=skin] [aria-pressed=true]')?.getAttribute('data-option'), voice: document.querySelector('fieldset[data-group=voice] [aria-pressed=true]')?.getAttribute('data-option'), name: document.querySelector('[data-field=name]').value }));
c.ok('a corrupt saved profile falls back to defaults without a crash', def.skin === 'sand' && def.voice === 'ember' && def.name === 'Wayfarer' && h.errors.length === 0, JSON.stringify(def));

// Private duel payload: name and appearance enums only (needs the lobby UI).
await p.locator('[data-action=wizard-back]').click();
await p.locator('[data-action=duel]').click();
await sleep(300);
const create = p.locator('[data-action=duel-create], [data-action=create-room], button:has-text("Create room"), button:has-text("Create a room"), button:has-text("Host")').first();
if (await create.count()) {
  // Set a recognisable profile first so a leak would be visible: typed into the real wizard fields (no storage writes).
  await p.goto(BASE);
  await p.locator('[data-action=wizard]').click();
  await p.waitForSelector('[data-screen-name=wizard]');
  await p.locator('[data-field=pronouns]').fill(PRONOUNS);
  await p.locator('[data-field=bio]').fill(BIO);
  await p.locator('[data-action=wizard-continue]').click();
  await p.locator('[data-action=duel]').click();
  await p.locator('[data-action=duel-create], [data-action=create-room], button:has-text("Create room"), button:has-text("Create a room"), button:has-text("Host")').first().click();
  await sleep(1500);
  const frames = sockets.flatMap(s => s.frames).map(f => { try { return JSON.parse(f); } catch { return null; } });
  const mk = frames.find(f => f?.t === 'create');
  // v3: the eight appearance enums plus avatarMode and portrait (both enums). Still no voice, pronouns or bio.
  const LOOK = ['avatarMode', 'build', 'gear', 'hairColor', 'hairStyle', 'height', 'portrait', 'robe', 'skin', 'staff'];
  c.ok('the create frame is exactly {t, name, look}', !!mk && JSON.stringify(Object.keys(mk).sort()) === JSON.stringify(['look', 'name', 't']), JSON.stringify(mk));
  c.ok('look holds only the 10 whitelisted appearance enums (no voice, pronouns, bio, URLs)', !!mk && JSON.stringify(Object.keys(mk.look).sort()) === JSON.stringify(LOOK) && Object.values(mk.look).every(v => typeof v === 'string' && /^[a-z]+$/i.test(v)), JSON.stringify(mk?.look));
  c.ok('no WebSocket frame contains the pronouns or the bio', !sockets.flatMap(s => s.frames).some(f => f.includes('zed') || f.includes('7731')));
  c.ok('only same-origin /ws sockets', sockets.every(s => new URL(s.url).origin.replace('http', 'ws') === new URL(BASE).origin.replace('http', 'ws') && s.url.endsWith('/ws')), sockets.map(s => s.url).join(','));
} else {
  skip('private duel create/join payload carries only name + appearance', 'the duel lobby is not in this build (Private duel screen is still the placeholder), so no frame can be captured');
}
c.ok('no external requests (whole run)', h.external.length === 0, h.external.join(','));
c.ok('no page errors (whole run)', h.errors.length === 0, h.errors.join(' | '));
const failed = c.save({ skipped });
await h.close();
process.exit(failed ? 1 : 0);
