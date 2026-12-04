// v7 QA helpers (batch 4). Read-only observation of the page plus real keys and clicks. Stored-profile setup goes
// through localStorage, the same way a returning player's browser holds it; nothing edits engine state.
import { BASE, sleep, realWait } from './chrome.mjs';
import { waitScreen } from './bot.mjs';

export const STORAGE_KEY = 'midnightShelterKiro.profile.v1';
export const HERO = { name: 'The Wayfarer', avatarMode: 'painted', portrait: 'ember', voice: 'ember' };

/** A saved profile as an older (customizing) version wrote it. Its identity must be discarded on load. */
export const oldProfile = (progress = {}, settings = {}) => ({
  v: 1,
  wizard: { name: 'Zed Custom', pronouns: 'zed/zir-QA', bio: 'BIO-SECRET-zk3', skin: 'ebony', hairStyle: 'braid', hairColor: 'silver', height: 'tall', build: 'broad', robe: 'forest', staff: 'moon', gear: 'circlet', voice: 'ash', avatarMode: 'custom', portrait: 'morrow' },
  // sound:false is the QA baseline (audio stays off until a suite clicks Sound). Pass { sound: undefined } to model a profile
  // that predates the preference (the game default is on); qa/sound-default.mjs does that.
  settings: { master: 61, music: 12, effects: 44, voice: 77, muted: false, sound: false, reducedMotion: 'off', typoAssist: true, ...settings },
  progress: { completed: [], trainingDone: false, wizardSaved: true, seenScenes: [], seenHints: [], ...progress },
});

export async function seedProfile(page, profile, query = '') {
  await page.goto(`${BASE}/${query}`);
  await page.evaluate(([k, v]) => { localStorage.clear(); localStorage.setItem(k, v); }, [STORAGE_KEY, JSON.stringify(profile)]);
  await page.goto(`${BASE}/${query}`);
  await page.waitForSelector('[data-screen]');
}
export const stored = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null'), STORAGE_KEY);
export const root = page => page.evaluate(() => { const a = document.querySelector('[data-screen]'); return Object.fromEntries([...a.attributes].filter(x => x.name.startsWith('data-')).map(x => [x.name.slice(5), x.value])); });

/** Every control a customization screen ever had (v1 to v6): none may exist anywhere. */
export const CUSTOMIZATION_SELECTORS = ['[data-action=wizard-continue]', '[data-action=wizard]', '[data-action=your-wizard]', 'button[data-mode]', 'fieldset[data-group]', '[data-field=name]', '[data-field=pronouns]', '[data-field=bio]', '[data-action=preview-voice]', '[data-voice-option]', '[data-portrait-option]', '[data-action=show-still]'];
export const customizationControls = page => page.evaluate(sels => sels.flatMap(s => [...document.querySelectorAll(s)].map(() => s)), CUSTOMIZATION_SELECTORS);

/** The video element on screen (first matching), as plain data. */
export const videoOf = (page, sel = 'video') => page.evaluate(s => {
  const v = document.querySelector(s);
  if (!v) return null;
  return { src: new URL(v.currentSrc || v.src, location.href).pathname, t: v.currentTime, d: v.duration, paused: v.paused, ended: v.ended, loop: v.loop, err: v.error ? v.error.code : null, w: v.videoWidth, h: v.videoHeight, fit: getComputedStyle(v).objectFit };
}, sel);

/** Waits with real time (videos do not follow the page clock). */
export async function videoUntil(page, pred, ms, sel = 'video') {
  for (let t = 0; t < ms; t += 200) { const v = await videoOf(page, sel); if (v && pred(v)) return v; await realWait(200); }
  return videoOf(page, sel);
}

/** Network log of one context: every path requested (same origin). */
export function netLog(ctx) {
  const paths = [];
  ctx.on('request', r => { try { paths.push(new URL(r.url()).pathname); } catch { /* ignore */ } });
  return paths;
}

/** Skip the opening with Esc (after its guard); land wherever the flow goes next. */
export async function skipOpening(page) {
  await waitScreen(page, 'opening');
  await realWait(450); await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('[data-screen]')?.getAttribute('data-screen') !== 'opening', null, { timeout: 5000 });
}

/** Computed focus facts of the battle: filter per top-level region, outline of targets, arrows inside the viewport. */
export const focusFacts = page => page.evaluate(() => {
  const b = document.querySelector('[data-battle]');
  if (!b) return null;
  const regions = Object.fromEntries([...b.children].filter(e => e.hasAttribute('data-region')).map(e => [e.getAttribute('data-region'), getComputedStyle(e).filter]));
  const outlined = [...b.querySelectorAll('*')].filter(e => { const cs = getComputedStyle(e); return cs.outlineStyle === 'dashed' && parseFloat(cs.outlineWidth) >= 3; })
    .map(e => e.getAttribute('data-region') ?? e.getAttribute('data-action') ?? (e.hasAttribute('data-card') ? `card${e.getAttribute('data-stars')}` : e.hasAttribute('data-echo') ? 'echo' : e.getAttribute('aria-label') ?? e.tagName));
  const arrows = [...b.querySelectorAll('button, [data-card]')].map(e => ({ e, cs: getComputedStyle(e, '::before') })).filter(x => x.cs.content === '"▼"')
    .map(({ e, cs }) => { const r = e.getBoundingClientRect(); const top = r.top + parseFloat(cs.top); let p = e.parentElement; let clipped = false;
      while (p && p !== document.body) { const pc = getComputedStyle(p); if (pc.overflow !== 'visible' || pc.overflowY !== 'visible') { const pr = p.getBoundingClientRect(); if (top < pr.top - 0.5) clipped = true; } p = p.parentElement; }
      return { inside: top >= r.top - 0.5 && top <= r.bottom, clipped, visible: cs.visibility !== 'hidden' && cs.display !== 'none' }; });
  const panel = b.querySelector(':scope > [data-lesson-panel]');
  return { target: b.getAttribute('data-focus-target'), want: b.getAttribute('data-focus-regions'), regions, lesson: panel ? getComputedStyle(panel).filter : null, outlined, arrows };
});

/**
 * Tutorial instruction containment: the lesson text is fully visible inside its own column (no clipped lines, inside
 * the footer and the viewport) and never overlaps the lesson controls. Returns a list of problems ([] = fine).
 */
export const instructionIssues = page => page.evaluate(() => {
  const out = [];
  const t = document.querySelector('[data-lesson]');
  const foot = document.querySelector('[data-lesson-panel]');
  if (!t || !foot) return ['no lesson text'];
  const r = t.getBoundingClientRect(); const f = foot.getBoundingClientRect();
  if (t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1) out.push(`text overflows its box ${t.scrollWidth}x${t.scrollHeight} > ${t.clientWidth}x${t.clientHeight}`);
  if (r.top < f.top - 0.5 || r.bottom > f.bottom + 0.5 || r.left < f.left - 0.5 || r.right > f.right + 0.5) out.push(`text outside the lesson panel ${Math.round(r.top)}-${Math.round(r.bottom)} vs ${Math.round(f.top)}-${Math.round(f.bottom)}`);
  if (r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push('text outside the viewport');
  // Every line box of the text must be visible (no line hidden by the panel's overflow).
  const range = document.createRange(); range.selectNodeContents(t);
  for (const lr of range.getClientRects()) { if (lr.bottom > f.bottom + 0.5 || lr.right > f.right + 0.5) { out.push(`a line is cut off at ${Math.round(lr.right)},${Math.round(lr.bottom)}`); break; } }
  for (const b of document.querySelectorAll('[data-lesson-controls] button')) {
    const br = b.getBoundingClientRect();
    if (Math.min(r.right, br.right) - Math.max(r.left, br.left) > 0.5 && Math.min(r.bottom, br.bottom) - Math.max(r.top, br.top) > 0.5) out.push(`text overlaps ${b.getAttribute('data-action')}`);
    if (br.bottom > f.bottom + 0.5 || br.right > innerWidth + 0.5) out.push(`${b.getAttribute('data-action')} outside the lesson panel`);
  }
  return out;
});

/**
 * Tutorial panel placement: one panel, in flow and in DOM order between the HUD and the arena, above the fold, sharp,
 * with the live action visible and not covered, and no second instruction place (no footer) in training.
 */
export const lessonPanelIssues = page => page.evaluate(() => {
  const out = [];
  const b = document.querySelector('[data-battle]');
  const panel = b?.querySelector(':scope > [data-lesson-panel]');
  if (!panel) return ['no lesson panel'];
  const hud = b.querySelector(':scope > [data-region=hud]'); const stage = b.querySelector(':scope > [data-region=stage]');
  const kids = [...b.children]; const ip = kids.indexOf(panel);
  if (!(hud && stage && kids.indexOf(hud) < ip && ip < kids.indexOf(stage))) out.push('panel is not between the HUD and the arena in DOM order');
  const pr = panel.getBoundingClientRect(); const hr = hud?.getBoundingClientRect(); const sr = stage?.getBoundingClientRect();
  if (hr && pr.top < hr.bottom - 0.5) out.push(`panel overlaps the HUD (${Math.round(pr.top)} < ${Math.round(hr.bottom)})`);
  if (sr && pr.bottom > sr.top + 0.5) out.push(`panel overlaps the arena (${Math.round(pr.bottom)} > ${Math.round(sr.top)})`);
  if (pr.top < 0 || pr.bottom > innerHeight + 0.5) out.push(`panel is not above the fold (${Math.round(pr.top)}-${Math.round(pr.bottom)} of ${innerHeight})`);
  if (pr.right > innerWidth + 0.5 || pr.left < -0.5) out.push('panel outside the viewport width');
  if (panel.querySelectorAll('[data-lesson-action]').length !== 1) out.push('not exactly one active prompt in the panel');
  const act = panel.querySelector('[data-lesson-action]'); const ar = act?.getBoundingClientRect();
  if (!ar || ar.width < 1 || ar.bottom > innerHeight + 0.5 || ar.right > innerWidth + 0.5) out.push('the current action is not visible');
  else {
    const label = panel.querySelector('[data-lesson] > p:not([data-lesson-action])');
    if (label && parseFloat(getComputedStyle(label).fontSize) >= parseFloat(getComputedStyle(act).fontSize)) out.push('the lesson label is not secondary to the action');
    if (!document.querySelector('dialog[open]')) { const e = document.elementFromPoint(ar.left + 6, ar.top + ar.height / 2); if (!e || !panel.contains(e)) out.push('something covers the action'); }
  }
  for (const rb of panel.querySelectorAll('[data-action=replay-narration]')) { const r = rb.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) out.push(`replay control is ${Math.round(r.width)}x${Math.round(r.height)}, under 44 px`); if (!rb.getAttribute('aria-label')) out.push('replay control has no accessible name'); }
  if (getComputedStyle(panel).filter !== 'none') out.push('the panel is blurred');
  if (document.querySelector('[data-region=footer]')) out.push('a footer still exists in training (instructions in one place)');
  return out;
});

/** Cast labels: in their reserved row, clear of the figure art, two lines, nothing wrapped past them. */
export const castLabelIssues = page => page.evaluate(() => {
  const out = [];
  for (const n of document.querySelectorAll('[data-cast-note]')) {
    const actor = n.closest('[data-role]');
    const art = actor?.querySelector('[data-pose]');
    const nr = n.getBoundingClientRect(); const ar = art?.getBoundingClientRect();
    if (ar && Math.min(nr.bottom, ar.bottom) - Math.max(nr.top, ar.top) > 0.5 && Math.min(nr.right, ar.right) - Math.max(nr.left, ar.left) > 0.5) out.push(`${n.getAttribute('data-cast-note')} label overlaps the figure`);
    if (n.scrollHeight > n.clientHeight + 1) out.push(`${n.getAttribute('data-cast-note')} label wraps beyond its row`);
    if (ar && ar.height < 60) out.push(`${n.getAttribute('data-cast-note')} figure squeezed to ${Math.round(ar.height)} px`);
  }
  return out;
});
