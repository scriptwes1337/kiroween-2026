// Cards, typos, repair, ward heal, card draw and travelling packets, with real key presses and clicks in Practice.
import { launch, Checks, shot, sleep } from './lib/chrome.mjs';
import { readState } from './lib/bot.mjs';
import { startPractice, meters } from './lib/practice.mjs';

const c = new Checks('battle-cards');
const h = await launch();
const p = h.page;
await startPractice(p, { rival: 'miso', wpm: 10, seed: 11 });
let s = await readState(p);
c.ok('three cards are drawn', s.cards.length === 3, s.cards.map(x => x.text).join(' | '));
const cardText = await p.locator('[data-card]').first().innerText();
c.ok('a card shows name, stars, exact text, length, damage and risk', /\d\/5/.test(cardText) && /Damage\s+\d+/.test(cardText) && /letter/.test(cardText) && /Risk/.test(cardText), cardText.replace(/\n/g, ' / '));
c.ok('the ward card says Spirit is full at 100 Spirit (tactical label)', /Spirit is full/.test(await p.locator('[data-effect=ward]').innerText()));
const firstHand = s.cards.map(x => x.text).sort().join('|');
await shot(p, 'battle-1-hand');

// Tap the cheapest attack card.
const cheap = [...s.cards].filter(x => x.effect === 'damage').sort((a, b) => a.dmg - b.dmg)[0];
await p.locator(`[data-card][data-slot="${cheap.slot}"]`).click();
await sleep(120);
s = await readState(p);
c.ok('tapping a card chooses it (SELECTED label, incantation shown)', s.stage === 'cast' && (await p.getByText('SELECTED').count()) === 1 && s.inc.text === cheap.text);
const before = (await meters(p))[0];
// Six deliberate typos, one Backspace each.
for (let i = 0; i < 6; i++) await p.keyboard.press('#');
await sleep(120);
s = await readState(p);
const after = (await meters(p))[0];
c.ok('typos show in red and cost Spirit', s.inc.wrong.length === 6 && after === before - 6, `${before} -> ${after}`);
await shot(p, 'battle-2-typos');
await p.keyboard.press(s.inc.text[0]);
await sleep(60);
s = await readState(p);
c.ok('a correct letter typed on top of pending wrong ones is not accepted as progress', s.inc.typed === '' && s.inc.wrong.length >= 6, `typed="${s.inc.typed}" wrong=${s.inc.wrong.length}`);
const spiritWrong = (await meters(p))[0];
while ((await readState(p)).inc.wrong.length > 0) { await p.keyboard.press('Backspace'); await sleep(30); }
s = await readState(p);
c.ok('Backspace repairs the wrong characters without refunding Spirit', s.inc.wrong === '' && (await meters(p))[0] === spiritWrong, `${spiritWrong} -> ${(await meters(p))[0]}`);
// Combat v3: Grinwick types each move at its pace (10 WPM here), so a rival packet can meet ours in the lane and the clash
// rule can cancel it. To test arrival (not the clash rule), the last part of the spell is typed only when the lane holds no
// rival packet and the rival's current windup needs at least 4 more seconds (more than the 2.8 s flight). Real time only.
async function waitQuietLane(label) {
  for (let i = 0; i < 400; i++) {
    const q = await p.evaluate(() => ({ foe: document.querySelectorAll('[data-packet][data-from=b]').length, cast: document.querySelector('[role=meter][aria-label="Rival casting"]')?.textContent ?? '', hint: Boolean(document.querySelector('dialog[open][data-dialog=hint]')) }));
    if (q.hint) { await sleep(450); await p.locator('[data-action=hint-ok]').click(); continue; }
    const m = /WINDUP · .+? ([\d.]+)\/(\d+)$/.exec(q.cast.replace(/\s+/g, ' ').trim());
    if (q.foe === 0 && m && (Number(m[2]) - Number(m[1])) / (10 * 5 / 60) >= 4) return true;
    await sleep(100);
  }
  console.log(`INFO  ${label}: the lane never became quiet`);
  return false;
}
await waitQuietLane('attack spell');
// Type the spell and watch the packet travel; the rival must not lose Spirit before arrival.
const foeBefore = (await meters(p))[3];
for (const ch of s.inc.text) { await p.keyboard.press(ch); await sleep(40); }
const samples = [];
for (let i = 0; i < 80; i++) {
  const st = await p.evaluate(() => ({ pos: [...document.querySelectorAll('[data-packet][data-from=a]')].map(e => Number(e.getAttribute('data-pos'))), foe: Number(document.querySelectorAll('[data-region=hud] [role=meter]')[3].getAttribute('aria-valuenow')) }));
  samples.push(st);
  if (i === 8) await shot(p, 'battle-3-packet-flight');
  if (st.pos.length === 0 && i > 3) break;
  await sleep(50);
}
const inFlight = samples.filter(x => x.pos.length > 0);
c.ok('a packet visibly travels along the lane', inFlight.length > 5 && inFlight[inFlight.length - 1].pos[0] > inFlight[0].pos[0] + 0.3, `${inFlight.length} samples`);
c.ok('the rival loses no Spirit while the packet is in flight', inFlight.every(x => x.foe === foeBefore));
c.ok('the rival loses Spirit on arrival', (await meters(p))[3] < foeBefore, `${foeBefore} -> ${(await meters(p))[3]}`);
s = await readState(p);
c.ok('the next hand is drawn without repeating cards', s.stage === 'choose' && s.cards.map(x => x.text).sort().join('|') !== firstHand);

// Ward: heals only on completion.
const ward = s.cards.find(x => x.effect === 'ward');
c.ok('when hurt, the ward card states a concrete heal (not "full")', /heals \d+ Spirit after you finish typing it/.test(await p.locator(`[data-card][data-slot="${ward.slot}"]`).innerText()));
await p.keyboard.press(String(ward.slot));
await sleep(100);
const spiritStart = (await meters(p))[0];
const half = ward.text.slice(0, Math.floor(ward.text.length / 2));
for (const ch of half) { await p.keyboard.press(ch); await sleep(30); }
c.ok('no healing before the ward is finished', (await meters(p))[0] === spiritStart, `${spiritStart} -> ${(await meters(p))[0]}`);
for (const ch of ward.text.slice(half.length)) { await p.keyboard.press(ch); await sleep(30); }
await sleep(150);
c.ok('Spirit rises once on completion and never above 100', (await meters(p))[0] > spiritStart && (await meters(p))[0] <= 100, `${spiritStart} -> ${(await meters(p))[0]}`);
c.ok('no page errors', h.errors.length === 0, h.errors.join(' | '));
c.ok('no external requests', h.external.length === 0);
const failed = c.save();
await h.close();
process.exit(failed ? 1 : 0);
