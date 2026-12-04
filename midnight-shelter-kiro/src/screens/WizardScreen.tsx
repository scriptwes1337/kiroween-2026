import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useApp } from '../app/context.ts';
import { BUILDS, GEARS, HAIR_COLORS, HAIR_STYLES, HEIGHTS, NAME_MAX, PRONOUNS_MAX, BIO_MAX, ROBES, SKINS, STAFFS, VOICES } from '../services/storage.ts';
import type { Look, Wizard } from '../services/storage.ts';
import { PAINTED_PORTRAITS } from '../ui/avatar/painted.ts';
import { Button } from '../ui/Button.tsx';
import { WizardSvg } from '../ui/WizardSvg.tsx';
import styles from './WizardScreen.module.css';

const SWATCH: Record<string, string> = {
  porcelain: '#f1d9c8', sand: '#e0b88f', bronze: '#bd8250', umber: '#8a5a38', ebony: '#5a3a2a', rose: '#e5a99a',
  black: '#17120f', brown: '#4d2f1c', silver: '#cfcfd8', copper: '#b5532a', gold: '#d9b45a', violet: '#7450b0',
  oxblood: '#6d1f2a', ink: '#223056', bone: '#cbbfa6', forest: '#2a5234',
};

/** Arrow keys move the choice inside a radio group (and focus follows), like native radio buttons. */
function arrowPick<T>(e: KeyboardEvent<HTMLElement>, options: readonly T[], current: T, pick: (v: T) => void): void {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  if (!step) return;
  e.preventDefault();
  const i = Math.max(0, options.indexOf(current));
  const next = options[(i + step + options.length) % options.length] as T;
  pick(next);
  const group = e.currentTarget;
  requestAnimationFrame(() => group.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
}

type Key = keyof Look;
function Group<T extends string>({ label, field, options, value, onPick, swatch }: { label: string; field: Key; options: readonly T[]; value: T; onPick: (v: T) => void; swatch?: boolean }) {
  return (
    <fieldset className={styles.group} data-group={field}>
      <legend className="label">{label}</legend>
      <div className={styles.opts}>
        {options.map(o => (
          <button key={o} type="button" className={`${styles.opt} ${swatch ? styles.sw : ''}`} aria-pressed={o === value} aria-label={`${label}: ${o}`} title={o}
            style={swatch ? { background: SWATCH[o] } : undefined} onClick={() => onPick(o)} data-option={o}>
            {swatch ? (o === value ? <span className={styles.tick} aria-hidden="true">✓</span> : null) : o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

const MODES = [
  { id: 'painted', name: 'Painted portrait', text: 'A finished illustrated wizard with a fixed face and outfit.' },
  { id: 'custom', name: 'Custom drawn wizard', text: 'Build your own: skin, hair, height, build, robe, staff and gear.' },
] as const;
const MODE_IDS = MODES.map(m => m.id);

export function WizardScreen({ after }: { after: 'story' | 'back' }) {
  const app = useApp();
  const w = app.wizard;
  const [previewPanic, setPanic] = useState(false);
  const set = (patch: Partial<Wizard>) => app.setWizard({ ...w, ...patch });
  const preview = () => {
    app.enableSound();
    app.audio.playVoice(`player-${w.voice}-promise`);
  };
  const painted = w.avatarMode === 'painted';
  const portraitIds = PAINTED_PORTRAITS.map(p => p.id);
  const chosen = PAINTED_PORTRAITS.find(p => p.id === w.portrait) ?? PAINTED_PORTRAITS[0];
  return (
    <section className={styles.wiz} data-screen-name="wizard" data-avatar-mode={w.avatarMode}>
      <div className={styles.view}>
        <WizardSvg className={styles.art} look={w} pose={previewPanic ? 'panic' : 'idle'} panic={previewPanic} title={`${w.name || 'Your wizard'}`} />
        <label className={styles.panic}><input type="checkbox" checked={previewPanic} onChange={e => setPanic(e.target.checked)} /> Show the hurt face</label>
        <div className={styles.modes} role="radiogroup" aria-label="Wizard style" onKeyDown={e => arrowPick(e, MODE_IDS, w.avatarMode, m => set({ avatarMode: m }))}>
          {MODES.map(m => (
            <button key={m.id} type="button" role="radio" aria-checked={w.avatarMode === m.id} tabIndex={w.avatarMode === m.id ? 0 : -1}
              className={styles.mode} onClick={() => set({ avatarMode: m.id })} data-mode={m.id}>
              <span className={styles.modeName}>{m.name}</span>
              <span className={styles.modeText}>{m.text}</span>
            </button>
          ))}
        </div>
      </div>
      <div className={styles.form}>
        <h1 className={styles.h1}>Your wizard</h1>
        <div className={styles.text}>
          <label>Name<input data-field="name" value={w.name} maxLength={NAME_MAX} onChange={e => set({ name: e.target.value.slice(0, NAME_MAX) })} /></label>
          <label>Pronouns (optional, stays on this device)<input data-field="pronouns" value={w.pronouns} maxLength={PRONOUNS_MAX} onChange={e => set({ pronouns: e.target.value.slice(0, PRONOUNS_MAX) })} /></label>
          <label className={styles.bio}>Fictional bio (optional, stays on this device)<input data-field="bio" value={w.bio} maxLength={BIO_MAX} onChange={e => set({ bio: e.target.value.slice(0, BIO_MAX) })} /></label>
        </div>
        {painted ? (
          <div className={styles.paintedBlock} data-group="portrait">
            <p className="label" id="portrait-label">Portrait</p>
            <div className={styles.portraits} role="radiogroup" aria-labelledby="portrait-label" onKeyDown={e => arrowPick(e, portraitIds, chosen?.id ?? portraitIds[0], id => set({ portrait: id }))}>
              {PAINTED_PORTRAITS.map(p => (
                <button key={p.id} type="button" role="radio" aria-checked={p.id === chosen?.id} tabIndex={p.id === chosen?.id ? 0 : -1}
                  className={styles.portrait} onClick={() => set({ portrait: p.id })} data-portrait={p.id}>
                  <img className={styles.thumb} src={p.thumbSrc} alt="" width={72} height={72} draggable={false} />
                  <span className={styles.pName}>{p.name}</span>
                  <span className={styles.pText}>{p.description}</span>
                </button>
              ))}
            </div>
            <p className={styles.note}>A painted portrait is a fixed illustration: hair, skin, height, build, robe, staff and gear do not change it. Choose Custom drawn wizard to shape your own.</p>
          </div>
        ) : (
          <div className={styles.groups}>
            <Group label="Skin" field="skin" options={SKINS} value={w.skin} onPick={skin => set({ skin })} swatch />
            <Group label="Hair color" field="hairColor" options={HAIR_COLORS} value={w.hairColor} onPick={hairColor => set({ hairColor })} swatch />
            <Group label="Hair style" field="hairStyle" options={HAIR_STYLES} value={w.hairStyle} onPick={hairStyle => set({ hairStyle })} />
            <Group label="Robe" field="robe" options={ROBES} value={w.robe} onPick={robe => set({ robe })} swatch />
            <Group label="Height" field="height" options={HEIGHTS} value={w.height} onPick={height => set({ height })} />
            <Group label="Build" field="build" options={BUILDS} value={w.build} onPick={build => set({ build })} />
            <Group label="Staff" field="staff" options={STAFFS} value={w.staff} onPick={staff => set({ staff })} />
            <Group label="Gear" field="gear" options={GEARS} value={w.gear} onPick={gear => set({ gear })} />
          </div>
        )}
        <fieldset className={styles.group} data-group="voice">
          <legend className="label">Voice (independent of the portrait)</legend>
          <div className={styles.opts}>
            {VOICES.map(v => (
              <button key={v} type="button" className={styles.opt} aria-pressed={w.voice === v} onClick={() => set({ voice: v })} data-option={v}>{v === 'ember' ? 'Ember' : 'Ash'}</button>
            ))}
            <Button onActivate={preview} data-action="voice-preview">Preview voice</Button>
          </div>
        </fieldset>
        <div className={styles.actions}>
          <Button onActivate={a => app.send({ type: 'open', target: 'title' }, a)} data-action="wizard-back">Back</Button>
          <Button variant="primary" autoFocus onActivate={a => app.send({ type: 'wizard-done' }, a)} data-action="wizard-continue">{after === 'story' ? 'Continue' : 'Save and return'}</Button>
        </div>
      </div>
    </section>
  );
}
