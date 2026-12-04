import type { ChapterContent } from '../content/index.ts';
import { botMoveView, effectivePace, enemyUltView } from '../shared/engine/battle.ts';
import type { Battle } from '../shared/engine/types.ts';
import { BALANCE } from '../shared/engine/balance.ts';
import type { Look } from '../services/storage.ts';
import { Button } from '../ui/Button.tsx';
import { Meter } from '../ui/Meter.tsx';
import { BossFace, WizardFace } from '../ui/Portraits.tsx';
import { spiritChange } from './fx/events.ts';
import { moveLine, wpmFromCps } from './hudText.ts';
import styles from './Hud.module.css';

interface Props { b: Battle; look: Look; boss: ChapterContent['boss']; onUltimate: () => void }

/**
 * HUD. The rival's centre meter reads the engine's move view (windup progress, recovery opening, stagger); its pace
 * is the engine's current typing rate. The player's pace is the engine's effective (recent-window) standard WPM.
 * No nominal pace is printed here. Without a move view the rival shows as quiet only if it is configured not to type
 * (pace 0); otherwise it reads "awaiting next move".
 */
export function Hud({ b, look, boss, onUltimate }: Props) {
  const a = b.sides.a;
  const foe = b.sides.b;
  const cfg = b.config;
  const move = botMoveView(b);
  // Quiet only when the rival is configured not to type (training, pace 0). Otherwise, with no move view, the rival
  // is shown neutrally as awaiting its next move: never inferred from a broken ward.
  const quiet = !move && cfg.rivalWpm <= 0;
  const ultReady = a.charge >= BALANCE.ultimate.cost;
  const myHit = spiritChange(b, 'a');
  const foeHit = spiritChange(b, 'b');
  const pace = effectivePace(b, 'a');
  const myPace = pace.keys > 0 && pace.spanSeconds >= 1 && Number.isFinite(pace.wpm) ? `${Math.round(pace.wpm)} WPM now` : null;
  // v7: a duel opponent's pace comes from the server's aggregate (zero until it really types).
  const foeHuman = effectivePace(b, 'b');
  const foePace = move && move.step === 'windup' && move.charsPerSecond > 0 ? `${Math.round(wpmFromCps(move.charsPerSecond))} WPM`
    : !move && foe.paceView && foeHuman.keys > 0 && foeHuman.spanSeconds >= 1 ? `${Math.round(foeHuman.wpm)} WPM now` : null;
  const ult = enemyUltView(b);
  const phase = move && move.phaseCount > 1 ? `Phase ${move.phaseIndex + 1}/${move.phaseCount}` : null;
  const phaseTitle = move && move.phaseCount > 1 ? `Phase ${move.phaseIndex + 1} of ${move.phaseCount}: ${move.phaseName}` : undefined;
  return (
    <header className={styles.hud} data-region="hud">
      <div className={styles.side}>
        <WizardFace className={styles.face} look={look} panic={a.panicLeft > 0} />
        <div className={styles.col}>
          <span className={styles.name}>{cfg.names.a}{myPace ? <span className={styles.pace} data-pace="a"> · {myPace}</span> : null}</span>
          <Meter value={a.spirit} max={BALANCE.maxSpirit} label="Spirit" tone="spirit" pulseKey={myHit?.id} delta={myHit?.delta} />
        </div>
      </div>
      <div className={styles.center}>
        <div className={styles.bars}>
          {foe.wardBroken
            // The engine fact (not an inference): a broken ward stops the rival for good, so the meter says what to do.
            ? <Meter value={0} max={1} label="Rival casting" tone="cast" text="Ward broken: cast the seal" />
            : quiet
            ? <Meter value={0} max={1} label="Rival is quiet" tone="cast" showNumber={false} />
            : move
              ? <Meter value={move.step === 'windup' ? move.typed : 0} max={Math.max(1, move.chars)} label="Rival casting" tone="cast" text={moveLine(move)} />
              : <Meter value={0} max={1} label="Rival casting" tone="cast" text="Rival: awaiting next move" />}
          <Meter value={a.charge} max={BALANCE.ultimate.cost} label="Soulfire" tone="ult" suffix="%" />

        </div>
        <Button variant={ultReady ? 'primary' : 'ghost'} disabled={!ultReady || b.phase !== 'playing'} onActivate={onUltimate} data-action="ultimate" aria-label="Soulfire Convergence, Shift plus Enter">
          <span className={styles.ultText}>Soulfire<small>Shift+Enter</small></span>
        </Button>
      </div>
      <div className={`${styles.side} ${styles.foe}`}>
        <div className={styles.col}>
          <span className={styles.name} title={phaseTitle}>{cfg.names.b}{phase ? <span className={styles.pace} data-phase> · {phase}</span> : null}{foePace ? <span className={styles.pace} data-pace="b"> · {foePace}</span> : null}{ult && ult.unlocked && !foe.wardBroken ? <span className={styles.pace} data-rival-ult-text> · {ult.windup ? `${ult.name}!` : `${ult.name} ${Math.round(ult.charge)}%`}</span> : null}</span>
          <Meter value={foe.spirit} max={cfg.bossSpirit} label="Spirit" tone="foe" pulseKey={foeHit?.id} delta={foeHit?.delta} />
          {/* v7: the rival's ultimate charge (thin bar; shown once its first power-up unlocked it). */}
          {ult && ult.unlocked && !foe.wardBroken ? (
            <span className={styles.ult} role="meter" aria-label={`Rival ultimate ${ult.name}`} aria-valuemin={0} aria-valuemax={ult.cost} aria-valuenow={Math.round(ult.charge)}
              data-rival-ult={ult.windup ? 'windup' : ult.charge >= ult.cost ? 'full' : 'charging'} title={`${ult.name}: ${Math.round(ult.charge)}%${ult.windup ? ', winding up' : ''}`}>
              <span className={styles.ultFill} style={{ width: `${Math.min(100, (ult.charge / ult.cost) * 100)}%` }} />
            </span>) : null}
        </div>
        <BossFace className={styles.face} boss={boss} panic={foe.panicLeft > 0} name={cfg.names.b} />
      </div>
    </header>
  );
}
