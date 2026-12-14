import { useEffect, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { Timer, useCountdown } from './useCountdown';

const GOAL = 12;
const TIME = 30;
const HOLES = 9;

interface Pop { id: number; hole: number; fish: boolean; hue: number }

const Fish = ({ hue }: { hue: number }) => (
  <svg viewBox="0 0 60 40" width="70">
    <path d="M8 20 Q24 2 44 20 Q24 38 8 20 Z" fill={`hsl(${hue} 85% 60%)`} stroke="#23395b" strokeWidth={2} />
    <path d="M44 20 L56 10 L56 30 Z" fill={`hsl(${hue} 85% 52%)`} stroke="#23395b" strokeWidth={2} />
    <circle cx="18" cy="17" r="3" fill="#1d2433" />
    <path d="M26 12 Q30 20 26 28" fill="none" stroke="#23395b" strokeWidth={1.5} opacity={0.6} />
  </svg>
);

// Plastic lookalike: a bottle with a fish-shaped label — close enough to fool a hungry fish.
const Bottle = ({ hue }: { hue: number }) => (
  <svg viewBox="0 0 60 40" width="70">
    <rect x="6" y="10" width="38" height="20" rx="8" fill="#cfeef7" stroke="#3b6b7a" strokeWidth={2} opacity={0.9} />
    <rect x="44" y="15" width="10" height="10" rx="2" fill={`hsl(${hue} 70% 55%)`} stroke="#3b6b7a" strokeWidth={2} />
    <path d="M12 20 Q20 13 30 20 Q20 27 12 20 Z" fill={`hsl(${hue} 85% 60%)`} opacity={0.8} />
    <path d="M10 14 L40 14" stroke="#fff" strokeWidth={2} opacity={0.7} />
  </svg>
);

export function FishOrPlastic({ onFinish }: GameProps) {
  const [pops, setPops] = useState<Pop[]>([]);
  const [caught, setCaught] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [flash, setFlash] = useState<{ hole: number; good: boolean } | null>(null);
  const done = useRef(false);
  const nextId = useRef(0);

  const left = useCountdown(TIME, () => {
    if (!done.current) {
      done.current = true;
      onFinish(false);
    }
  });

  useEffect(() => {
    const spawn = setInterval(() => {
      setPops((ps) => {
        const busy = new Set(ps.map((p) => p.hole));
        const free = Array.from({ length: HOLES }, (_, i) => i).filter((i) => !busy.has(i));
        if (!free.length) return ps;
        const pop = { id: nextId.current++, hole: free[Math.floor(Math.random() * free.length)], fish: Math.random() < 0.55, hue: Math.floor(Math.random() * 360) };
        setTimeout(() => setPops((cur) => cur.filter((p) => p.id !== pop.id)), 1300 + Math.random() * 500);
        return [...ps, pop];
      });
    }, 550);
    return () => clearInterval(spawn);
  }, []);

  const tap = (p: Pop) => {
    if (done.current) return;
    setPops((ps) => ps.filter((x) => x.id !== p.id));
    setFlash({ hole: p.hole, good: p.fish });
    setTimeout(() => setFlash(null), 300);
    if (p.fish) {
      const n = caught + 1;
      setCaught(n);
      if (n >= GOAL) {
        done.current = true;
        onFinish(true, mistakes === 0 ? 10 : 0);
      }
    } else setMistakes((m) => m + 1);
  };

  return (
    <div className="mg mg--sea">
      <Timer left={left} total={TIME} />
      <div className="mg__stats">
        <span>🐟 {caught}/{GOAL}</span>
        <span>🧴 mistakes {mistakes}</span>
      </div>
      <div className="holes">
        {Array.from({ length: HOLES }, (_, i) => {
          const p = pops.find((x) => x.hole === i);
          return (
            <div key={i} className={`hole ${flash?.hole === i ? (flash.good ? 'hole--good' : 'hole--bad') : ''}`}>
              {p && (
                <button className="pop" onClick={() => tap(p)} aria-label={p.fish ? 'fish' : 'plastic'}>
                  {p.fish ? <Fish hue={p.hue} /> : <Bottle hue={p.hue} />}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
