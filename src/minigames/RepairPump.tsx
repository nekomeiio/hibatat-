import { useEffect, useRef, useState } from 'react';
import type { GameProps } from './Shell';

const GOAL = 8;
const BAND = 0.14;

/** Rhythm game: a spark sweeps back and forth; tap while it's inside the green band. */
export function RepairPump({ onFinish }: GameProps) {
  const [pos, setPos] = useState(0);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [band, setBand] = useState(0.6);
  const [feedback, setFeedback] = useState<'good' | 'miss' | null>(null);
  const posRef = useRef(0);
  const done = useRef(false);

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const loop = (t: number) => {
      // Ping-pong, speeding up slightly as the pump comes back to life.
      const speed = 0.0007 + hits * 0.00006;
      const p = ((t - start) * speed) % 2;
      posRef.current = p < 1 ? p : 2 - p;
      setPos(posRef.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [hits]);

  const tap = () => {
    if (done.current) return;
    const good = Math.abs(posRef.current - band) <= BAND / 2;
    setFeedback(good ? 'good' : 'miss');
    setTimeout(() => setFeedback(null), 250);
    if (good) {
      const n = hits + 1;
      setHits(n);
      setBand(0.15 + Math.random() * 0.7);
      if (n >= GOAL) {
        done.current = true;
        setTimeout(() => onFinish(true, misses <= 2 ? 5 : 0), 600);
      }
    } else setMisses((m) => m + 1);
  };

  const tapRef = useRef(tap);
  tapRef.current = tap;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        tapRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const flow = hits / GOAL;
  return (
    <div className="mg mg--desert" onClick={tap}>
      <div className="mg__stats">
        <span>🔧 {hits}/{GOAL}</span>
        <span>misses {misses}</span>
      </div>
      <svg viewBox="0 0 200 140" className="pump-art" aria-hidden>
        <rect x="80" y="40" width="24" height="70" rx="4" fill="#7d8a95" stroke="#3d4650" strokeWidth={3} />
        <path d="M92 44 L50 30" stroke="#3d4650" strokeWidth={6} strokeLinecap="round" className={feedback === 'good' ? 'pump-handle--pump' : ''} />
        <path d="M104 80 L130 80 L130 92" fill="none" stroke="#3d4650" strokeWidth={6} />
        <path d="M126 96 q4 30 0 34 q-4 -4 0 -34" fill="#5fb7d9" opacity={flow} />
        <ellipse cx="130" cy="130" rx={10 + flow * 30} ry={4 + flow * 4} fill="#5fb7d9" opacity={0.4 + flow * 0.6} />
        {flow < 1 && <text x="60" y="130" fontSize="10" fill="#7a4b20">{['rattle', 'clank', 'creak'][hits % 3]}…</text>}
      </svg>
      <div className={`gauge ${feedback ? `gauge--${feedback}` : ''}`}>
        <div className="gauge__band" style={{ left: `${(band - BAND / 2) * 100}%`, width: `${BAND * 100}%` }} />
        <div className="gauge__spark" style={{ left: `${pos * 100}%` }} />
      </div>
      <p className="muted small">Click anywhere or press Space</p>
    </div>
  );
}
