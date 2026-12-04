// Destination panel: where the wizard stands and the full quest details of the selected stop (default: the next one).
// Everything critical is visible without hover; it holds no chapter button, so `data-action=chapter-*` stays unique.
import type { ChapterId } from '../../content/index.ts';
import { CHAPTERS, chapterById } from '../../content/index.ts';
import type { Progress, Wizard } from '../../services/storage.ts';
import { BossFace, WizardFace } from '../../ui/Portraits.tsx';
import { CHAPTER_TOTAL, chapterNumber, freedNames, nodeRole, placeName, stillLocked } from './journey.ts';
import type { NodeId } from './journey.ts';
import styles from '../MapScreen.module.css';

interface Props { progress: Progress; next: ChapterId | null; wizard: Wizard; current: NodeId; selected: ChapterId }

export function MapPanel({ progress, next, wizard, current, selected }: Props) {
  const c = chapterById(selected);
  const n = chapterNumber(selected);
  const role = nodeRole(progress, selected);
  const prev = CHAPTERS[n - 2]?.title ?? '';
  const heading = selected === next ? 'Next destination' : role === 'completed' ? `Chapter ${n}: won` : role === 'locked' ? `Chapter ${n}: locked` : `Chapter ${n}: open`;
  const state = role === 'completed'
    ? `${selected === 'devil' ? 'Contract burned.' : 'Lock broken.'} Play again any time; a replay does not change your progress.`
    : role === 'locked' ? `Locked: win "${prev}" first.`
    : selected === next ? `Press "Continue chapter ${n}" on the map to go.` : 'Open.';
  const freed = freedNames(progress.completed);
  const locked = stillLocked(progress);
  return (
    <aside className={styles.panel} data-map-panel data-map-selected={selected} aria-labelledby="map-panel-title">
      <div className={styles.here}>
        <span className={styles.hereFace} aria-hidden="true"><WizardFace look={wizard} className={styles.tokenFace} /></span>
        <span>
          <span className="label">You are here</span>
          <span className={styles.wizName}>{wizard.name || 'Your wizard'}</span>
          <span className={styles.place}>{placeName(current)}</span>
        </span>
      </div>
      <div className={styles.dest} data-map-dest-role={role}>
        <p className="label">{heading}</p>
        <div className={styles.destHead}>
          <BossFace className={styles.destFace} boss={c.boss} name={c.bossName} />
          <div>
            <h2 className={styles.destTitle} id="map-panel-title">{c.title}</h2>
            <p className="label">Chapter {n} of {CHAPTER_TOTAL}{c.id === 'devil' ? '' : ` · ${c.person}`}</p>
          </div>
        </div>
        <p className={styles.subtitle} data-map-subtitle>{c.mapSubtitle}</p>
        <p className={styles.objective}>{c.objective}</p>
        <p className={styles.state}>{state}</p>
      </div>
      <p className={styles.freed}>
        {freed.length ? `Freed: ${freed.join(', ')}.` : 'No one freed yet.'}
        {locked.length ? ` Still locked: ${locked.join(', ')}.` : ''}
      </p>
    </aside>
  );
}
