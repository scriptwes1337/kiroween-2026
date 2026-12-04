import type { CSSProperties } from 'react';
import type { ChapterContent } from '../content/index.ts';
import { useRef } from 'react';
import { botMoveView, sealInFlight } from '../shared/engine/battle.ts';
import type { Battle } from '../shared/engine/types.ts';
import type { Look } from '../services/storage.ts';
import { BOSS_ANCHORS, RELEASE_ANCHORS, mirror, wizardAnchors } from '../ui/avatar/anchors.ts';
import { poseArtFor } from '../ui/poseArt.ts';
import { resolveAvatar } from '../ui/avatar/painted.ts';
import type { AvatarLook } from '../ui/avatar/painted.ts';
import { BossBody } from '../ui/Portraits.tsx';
import { WizardSvg } from '../ui/WizardSvg.tsx';
import { ReticleSigil, ShieldSigil } from './cards/Sigils.tsx';
import { Burst, Streak } from './fx/Fx.tsx';
import { actorPose, castCaption, healOn, impactOn, launchOf, poseOf } from './fx/events.ts';
import { CastNote } from './CastNote.tsx';
import { seconds } from './format.ts';
import { Lane } from './Lane.tsx';
import styles from './Stage.module.css';

/** `observe`: a watch-only lesson (the Wayfarer plays by itself), so player input hints become observation text. */
interface Props { b: Battle; look: Look; boss: ChapterContent['boss']; backdrop: string; observe?: boolean }

const pct = (n: number): string => `${(n * 100).toFixed(1)}%`;

/**
 * Wizard, lane and rival in named columns. Nothing here overlaps the typing area or the primary panel.
 * Effects are local to an actor: the staff streak at launch, shards and a recoil on impact, warm motes on a heal.
 * Anchor points come from the avatar API (painted portrait or drawn wizard, and the boss stills).
 */
export function Stage({ b, look, boss, backdrop, observe = false }: Props) {
  const a = b.sides.a;
  const foe = b.sides.b;
  const names = b.config.names;
  const defending = Boolean(a.curse) || Boolean(a.jinx);
  const hitA = impactOn(b, 'a');
  const hitB = impactOn(b, 'b');
  const healA = healOn(b, 'a');
  const outL = launchOf(b, 'a');
  const inL = launchOf(b, 'b');
  const seal = sealInFlight(b, 'a');
  const sealLaunch = Boolean(outL && seal && outL.packetId === seal.packetId);
  // Boss phase change: a banner for 2 s of engine time when the rival's plan moves to its next phase.
  const move = botMoveView(b);
  const phaseRef = useRef<{ index: number; at: number } | null>(null);
  if (move && (!phaseRef.current || phaseRef.current.index !== move.phaseIndex)) phaseRef.current = { index: move.phaseIndex, at: phaseRef.current ? b.time : -99 };
  const phaseBanner = move && phaseRef.current && b.time - phaseRef.current.at < 2 ? `Phase ${move.phaseIndex + 1} of ${move.phaseCount}: ${move.phaseName}` : null;
  const avatarLook = look as AvatarLook;
  const av = resolveAvatar(avatarLook);
  // A painted wizard who holds the staff on the viewer's left is mirrored so the staff (and the spell) faces the rival.
  const flip = av.mode === 'painted' && av.portrait.staffSide === 'left';
  const idle = wizardAnchors(avatarLook);
  // v7: while the delivered release painting is shown, the spell leaves its extended staff tip, not the idle one.
  const poseA = poseOf(actorPose(b, 'a'));
  const releaseA = av.mode === 'painted' && poseA === 'release' && poseArtFor(av.portrait.id, 'release') && av.portrait.id === 'ember';
  const raw = releaseA ? { ...idle, staffTip: RELEASE_ANCHORS.ember } : idle;
  const anchors = flip ? { ...raw, staffTip: mirror(raw.staffTip), chest: mirror(raw.chest) } : raw;
  const ratio = av.mode === 'painted' ? `${av.portrait.width} / ${av.portrait.height}` : '120 / 200';
  const poseB = poseOf(actorPose(b, 'b'));
  const bossA = poseB === 'release' && poseArtFor(boss, 'release') ? { ...BOSS_ANCHORS[boss], hand: RELEASE_ANCHORS[boss] } : BOSS_ANCHORS[boss];
  const wizVars = { aspectRatio: ratio, ['--staff-x' as string]: pct(anchors.staffTip.x), ['--staff-y' as string]: pct(anchors.staffTip.y), ['--chest-x' as string]: pct(anchors.chest.x), ['--chest-y' as string]: pct(anchors.chest.y) } as CSSProperties;
  const bossVars = { ['--hand-x' as string]: pct(bossA.hand.x), ['--hand-y' as string]: pct(bossA.hand.y), ['--chest-x' as string]: pct(bossA.chest.x), ['--chest-y' as string]: pct(bossA.chest.y) } as CSSProperties;
  const targetName = names.b;
  const route = a.curse
    ? <><ShieldSigil /> DEFEND: {a.curse.kind === 'swarm' ? 'ghost swarm' : `${a.curse.kind} curse`} from {targetName}</>
    : a.task ? <>{a.task.name} <span aria-hidden="true">→</span> TARGET: {targetName}</>
    : a.stage === 'choose' ? (observe ? <>Watch: the Wayfarer picks a spell · target {targetName}</> : <>Choose a spell: press 1, 2 or 3 · target {targetName}</>) : null;
  return (
    <section className={styles.stage} data-region="stage" style={{ backgroundImage: `linear-gradient(180deg, rgb(11 10 8 / 0.55), rgb(11 10 8 / 0.82)), url(${backdrop})` }}>
      <div className={styles.actor} data-role="you" data-hit={hitA ? hitA.id : undefined}>
        <span className={`${styles.chip} ${defending ? styles.defend : ''}`}>{defending ? <><ShieldSigil /> DEFEND</> : 'YOU'}</span>
        <CastNote side="a" caption={castCaption(b, 'a')} />
        <span className={`${styles.figure} ${hitA ? styles.recoil : ''}`} style={wizVars} data-anchors={anchors.source}>
          <WizardSvg className={styles.art} look={look} pose={poseA} panic={a.panicLeft > 0} flip={flip} title={names.a} />
          {outL ? <Streak key={`s${outL.id}`} id={outL.id} tone={sealLaunch ? 'ember' : 'gold'} style={{ left: 'var(--staff-x)', top: 'var(--staff-y)', width: sealLaunch ? '200px' : '140px', rotate: '14deg', height: sealLaunch ? '5px' : undefined }} /> : null}
          {outL ? <Burst key={`b${outL.id}`} id={outL.id} tone="ember" count={6} size={34} style={{ left: 'var(--staff-x)', top: 'var(--staff-y)' }} /> : null}
          {hitA ? <Burst key={`h${hitA.id}`} id={hitA.id} tone="blood" kind="shard" count={8} size={84} style={{ left: 'var(--chest-x)', top: 'var(--chest-y)' }} /> : null}
          {healA ? <Burst key={`m${healA.id}`} id={healA.id} tone="teal" count={6} size={64} style={{ left: 'var(--chest-x)', top: 'var(--chest-y)' }} /> : null}
        </span>
        {hitA ? <span key={`d${hitA.id}`} className={styles.dmg} aria-hidden="true">−{hitA.amount}</span> : null}
        {healA ? <span key={`h${healA.id}`} className={`${styles.dmg} ${styles.healNum}`} aria-hidden="true">+{healA.amount}</span> : null}
      </div>
      <div className={styles.mid}>
        <p className={styles.route} data-route>{route}</p>
        {phaseBanner ? <p className={styles.phase} data-boss-phase={move?.phaseId}>{phaseBanner}</p> : null}
        {/* v5: the final seal has no accuracy requirement; it only has to be typed exactly and arrive. */}
        {seal ? <p className={styles.seal} data-seal-flight={seal.packetId}>Your final seal is in flight: lands in {seconds(seal.secondsLeft)}. Keep casting.</p> : null}
        <Lane b={b} />
      </div>
      <div className={styles.actor} data-role="target" data-hit={hitB ? hitB.id : undefined}>
        <span className={`${styles.chip} ${styles.target}`}><ReticleSigil /> TARGET: {targetName}</span>
        <CastNote side="b" caption={castCaption(b, 'b', move?.name)} />
        <span className={`${styles.figure} ${styles.bossFig} ${hitB ? styles.recoilFoe : ''}`} style={bossVars}>
          <BossBody className={styles.art} boss={boss} panic={foe.panicLeft > 0} name={targetName} pose={poseB} />
          {inL ? <Streak key={`s${inL.id}`} id={inL.id} tone="blood" style={{ right: 'calc(100% - var(--hand-x))', top: 'var(--hand-y)', width: '120px', rotate: '-12deg', transformOrigin: '100% 50%' }} /> : null}
          {hitB ? <Burst key={`h${hitB.id}`} id={hitB.id} tone="ember" kind="shard" count={8} size={84} style={{ left: 'var(--chest-x)', top: 'var(--chest-y)' }} /> : null}
        </span>
        {hitB ? <span key={`d${hitB.id}`} className={styles.dmg} aria-hidden="true">−{hitB.amount}</span> : null}
      </div>
    </section>
  );
}
