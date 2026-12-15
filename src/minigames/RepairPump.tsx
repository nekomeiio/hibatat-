import { useEffect, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { BackdropFade, isTyping } from './kit';

const ART = '/games/africa';
/** Pump artwork from wreck (0) to fully repaired (6). Each good tap rebuilds one stage. */
const STAGES = Array.from({ length: 7 }, (_, i) => `${ART}/pump-${i}.webp`);
const LEVELS = STAGES.length - 1;
const MAX_MISSES = 6;
const BAND = 0.2;
/** Half the spark's width on the gauge: a tap counts if any part of the spark touches the band. */
const SPARK = 0.025;

/** Where the spark is at time `t` (ms, performance clock): a 0→1→0 sweep. */
type Sweep = { t0: number; p0: number; speed: number };
const phaseAt = (s: Sweep, t: number) => (((s.p0 + (t - s.t0) * s.speed) % 2) + 2) % 2;
const posAt = (s: Sweep, t: number) => { const p = phaseAt(s, t); return p < 1 ? p : 2 - p; };
const speedFor = (level: number) => 0.0007 + level * 0.00009;

/** Rhythm game: a spark sweeps the gauge; tap while it's in the green band to rebuild the pump stage by stage. */
export function RepairPump({ onFinish }: GameProps) {
  const [level, setLevel] = useState(0);
  const [misses, setMisses] = useState(0);
  const [band, setBand] = useState(0.6);
  const [feedback, setFeedback] = useState<{ good: boolean; n: number } | null>(null);
  const done = useRef(false);
  const levelRef = useRef(0);
  const missRef = useRef(0);
  const bandRef = useRef(0.6);
  const sweep = useRef<Sweep>({ t0: performance.now(), p0: 0, speed: speedFor(0) });
  const spark = useRef<HTMLDivElement>(null);

  // Move the spark straight on the DOM every frame — no React re-render between the spark and your eye.
  useEffect(() => {
    let raf = 0;
    const loop = (t: number) => {
      if (spark.current) spark.current.style.left = `${posAt(sweep.current, t) * 100}%`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  /** Judge the tap at the exact moment it happened (the event's own timestamp), not the last drawn frame. */
  const tap = (at: number) => {
    if (done.current) return;
    const pos = posAt(sweep.current, at);
    const good = Math.abs(pos - bandRef.current) <= BAND / 2 + SPARK;
    setFeedback({ good, n: performance.now() });
    if (good) {
      const n = levelRef.current + 1;
      levelRef.current = n;
      setLevel(n);
      if (n >= LEVELS) {
        done.current = true;
        // Last stage filled: straight to the results.
        onFinish(true, missRef.current <= 2 ? 5 : 0);
        return;
      }
      // Next stage: the band jumps somewhere new and the spark speeds up, carrying on from where it is.
      const now = performance.now();
      sweep.current = { t0: now, p0: phaseAt(sweep.current, now), speed: speedFor(n) };
      let next = bandRef.current;
      while (Math.abs(next - bandRef.current) < 0.25) next = 0.15 + Math.random() * 0.7;
      bandRef.current = next;
      setBand(next);
    } else {
      missRef.current += 1;
      setMisses(missRef.current);
      if (missRef.current >= MAX_MISSES) {
        done.current = true;
        setTimeout(() => onFinish(false), 900);
      }
    }
  };

  const tapRef = useRef(tap);
  tapRef.current = tap;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || (e.code !== 'Space' && e.key !== 'Enter')) return;
      e.preventDefault();
      if (!e.repeat) tapRef.current(e.timeStamp);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const fixed = level >= LEVELS;
  return (
    <div className="mg mg--desert pump-game" onPointerDown={(e) => { e.preventDefault(); tap(e.timeStamp); }}>
      {/* Past the halfway stage the desert slowly greens over. */}
      <BackdropFade src={`${ART}/savanna.jpg`} amount={(level - LEVELS / 2) / (LEVELS / 2)} />
      <div className="mg__stats">
        <span>🔧 stage {Math.min(level + 1, LEVELS)}/{LEVELS}</span>
        <span className="small">{fixed ? 'The pump is fixed — water for the village!' : 'Tap when the spark is in the green zone.'}</span>
        <span className={misses >= MAX_MISSES - 1 ? 'is-warn' : ''}>misses {misses}/{MAX_MISSES}</span>
      </div>
      <div className="pump-stage">
        <span className="pump-stage__shadow" />
        <img key={level} src={STAGES[level]} alt={fixed ? 'repaired pump' : `broken pump, stage ${level + 1}`} draggable={false} className={`pump-stage__img ${feedback && !feedback.good ? 'is-miss' : ''}`} />
        {fixed && <><span className="pump-stage__water" /><span className="pump-stage__puddle" /></>}
        {feedback && <span key={feedback.n} className={`pump-stage__pop ${feedback.good ? 'is-good' : 'is-bad'}`}>{feedback.good ? (fixed ? 'Fixed!' : 'Clank! ✓') : 'Miss'}</span>}
      </div>
      <div className={`gauge ${feedback ? (feedback.good ? 'gauge--good' : 'gauge--miss') : ''}`} key={feedback?.n}>
        <div className="gauge__band" style={{ left: `${(band - BAND / 2) * 100}%`, width: `${BAND * 100}%` }} />
        <div className="gauge__spark" ref={spark} />
      </div>
      <p className="muted small">Tap anywhere here or press Space</p>
    </div>
  );
}
