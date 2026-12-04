import { Dialog, DialogButton } from '../ui/Dialog.tsx';
import { Button } from '../ui/Button.tsx';
import type { Settings } from '../services/storage.ts';
import { useApp } from './context.ts';
import styles from './SettingsDialog.module.css';

const SLIDERS = [['master', 'Master'], ['music', 'Music'], ['effects', 'Effects and ambience'], ['voice', 'Voice']] as const;

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const app = useApp();
  const s = app.settings;
  const set = (patch: Partial<Settings>) => app.setSettings({ ...s, ...patch });
  return (
    <Dialog title="Settings" onEscape={onClose} id="settings">
      <div className={styles.grid}>
        <Button onActivate={app.toggleSound} aria-pressed={s.sound} data-action="sound-toggle">
          {s.sound ? 'Sound is on' : 'Turn sound on'}
        </Button>
        <label className={styles.check}><input type="checkbox" checked={s.muted} onChange={e => set({ muted: e.target.checked })} /> Mute everything</label>
        {SLIDERS.map(([k, label]) => (
          <label key={k} className={styles.row}>
            <span>{label} {s[k]}</span>
            <input type="range" min={0} max={100} value={s[k]} onChange={e => set({ [k]: Number(e.target.value) } as Partial<Settings>)} aria-label={`${label} volume`} data-slider={k} />
          </label>
        ))}
        <label className={styles.row}>
          <span>Motion</span>
          <select value={s.reducedMotion} onChange={e => set({ reducedMotion: e.target.value as Settings['reducedMotion'] })} data-setting="motion">
            <option value="system">Follow my system</option><option value="on">Reduce motion</option><option value="off">Allow motion</option>
          </select>
        </label>
        <label className={styles.check}><input type="checkbox" checked={s.typoAssist} onChange={e => set({ typoAssist: e.target.checked })} /> Typo assist: show a Backspace cue after a mistake</label>
        <Button onActivate={app.resetHints} data-action="reset-hints">Show hints again</Button>
      </div>
      <div className="dlg-actions"><DialogButton variant="primary" data-autofocus onActivate={onClose} data-action="close-settings">Close</DialogButton></div>
    </Dialog>
  );
}
