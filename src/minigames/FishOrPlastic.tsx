import { useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { rand, useLoop } from './kit';
import { Timer, useCountdown } from './useCountdown';

const GOAL = 12;
const TIME = 30;
const ART = '/games/americas';

/** Each bottle is coloured like one of the fish, so a hungry fish could mistake it. Sprites face left. */
const FISH = [`${ART}/fish-blue.png`, `${ART}/fish-clown.png`, `${ART}/fish-yellow.png`];
const BOTTLES = [`${ART}/bottle-blue.png`, `${ART}/bottle-orange.png`, `${ART}/bottle-yellow.png`];

/** Something swimming past: position in % of the scene, speed in %/s. */
interface Pop { id: number; fish: boolean; src: string; x: number; y: number; vx: number; vy: number; w: number; age: number; life: number }

export function FishOrPlastic({ onFinish }: GameProps) {
  const [pops, setPops] = useState<Pop[]>([]);
  const [caught, setCaught] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [flash, setFlash] = useState<{ id: number; x: number; y: number; good: boolean } | null>(null);
  const done = useRef(false);
  const nextId = useRef(0);
  const popsRef = useRef<Pop[]>([]);
  const spawnIn = useRef(0.2);
  const elapsed = useRef(0);
  const caughtRef = useRef(0);
  const mistakesRef = useRef(0);

  const left = useCountdown(TIME, () => {
    if (!done.current) {
      done.current = true;
      onFinish(false);
    }
  });

  useLoop((dt) => {
    if (done.current) return;
    elapsed.current += dt;
    // Everything speeds up as the round goes on.
    const pace = 1 + elapsed.current / TIME;
    let list = popsRef.current
      .map((p) => ({ ...p, x: p.x + p.vx * dt, y: Math.max(10, Math.min(90, p.y + p.vy * dt)), age: p.age + dt }))
      .filter((p) => p.age < p.life && p.x > -12 && p.x < 112);
    spawnIn.current -= dt;
    if (spawnIn.current <= 0 && list.length < 7) {
      spawnIn.current = rand(0.22, 0.55) / pace;
      const fish = Math.random() < 0.55;
      // Plastic always drifts all the way across; fish may also flash up mid-water and dart off.
      const fromSide = !fish || Math.random() < 0.4;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const speed = rand(14, 34) * pace;
      let x = fromSide ? (dir > 0 ? -8 : 108) : rand(12, 88);
      let y = rand(14, 86);
      // Keep fresh arrivals from stacking on top of each other.
      for (let k = 0; k < 6 && list.some((p) => Math.abs(p.x - x) < 12 && Math.abs(p.y - y) < 14); k++) { y = rand(14, 86); if (!fromSide) x = rand(12, 88); }
      list = [...list, {
        id: nextId.current++, fish, src: (fish ? FISH : BOTTLES)[Math.floor(Math.random() * 3)],
        x, y, vx: dir * (fromSide ? speed : speed * 0.4), vy: rand(-4, 4),
        w: rand(9, 14), age: 0, life: fromSide ? 99 : rand(0.8, 1.5) / Math.sqrt(pace),
      }];
    }
    popsRef.current = list;
    setPops(list);
  });

  /**
   * One handler for the whole scene. Sprites sit in rectangles bigger than their shapes, so a fish's
   * empty corner could swallow a tap meant for a bottle. Score every item by how close the tap is to
   * its shape (an ellipse; bottles get a more generous, boxier zone) and take the best match.
   */
  /** Extra tap room around every bottle, in screen pixels. */
  const BOTTLE_PAD_PX = 26;
  const reefRef = useRef<HTMLDivElement>(null);
  const onReefDown = (e: React.PointerEvent) => {
    let best: { p: Pop; score: number } | null = null;
    for (const el of reefRef.current?.querySelectorAll<HTMLElement>('.swimmer') ?? []) {
      const p = popsRef.current.find((x) => x.id === Number(el.dataset.id));
      if (!p) continue;
      const r = el.getBoundingClientRect();
      // Bottles get a padded box around the sprite: a near miss still counts.
      const pad = p.fish ? 0 : Math.max(BOTTLE_PAD_PX, Math.min(r.width, r.height) * 0.45);
      const nx = Math.abs(e.clientX - (r.left + r.width / 2)) / (r.width / 2 + pad);
      const ny = Math.abs(e.clientY - (r.top + r.height / 2)) / (r.height / 2 + pad);
      const fit = p.fish ? Math.hypot(nx, ny) : Math.max(nx, ny);
      // A bottle wins a tie with a fish, so the bigger zone never makes you hit a fish by mistake.
      const score = p.fish ? fit : fit * 0.7;
      if (fit <= (p.fish ? 0.95 : 1) && (!best || score < best.score)) best = { p, score };
    }
    if (best) tap(best.p);
  };

  const tap = (p: Pop) => {
    if (done.current || !popsRef.current.some((x) => x.id === p.id)) return;
    popsRef.current = popsRef.current.filter((x) => x.id !== p.id);
    setPops(popsRef.current);
    setFlash({ id: p.id, x: p.x, y: p.y, good: !p.fish });
    setTimeout(() => setFlash((f) => (f?.id === p.id ? null : f)), 350);
    if (!p.fish) {
      caughtRef.current += 1;
      setCaught(caughtRef.current);
      if (caughtRef.current >= GOAL) {
        done.current = true;
        onFinish(true, mistakesRef.current === 0 ? 10 : 0);
      }
    } else {
      mistakesRef.current += 1;
      setMistakes(mistakesRef.current);
    }
  };

  return (
    <div className="mg mg--ocean">
      <Timer left={left} total={TIME} />
      <div className="mg__stats">
        <span>🧴 {caught}/{GOAL} plastic</span>
        <span className="small">Tap the plastic — leave the fish alone.</span>
        <span>🐟 mistakes {mistakes}</span>
      </div>
      <div className="reef" ref={reefRef} onPointerDown={onReefDown}>
        {pops.map((p) => (
          <button
            key={p.id}
            className="swimmer"
            tabIndex={-1}
            data-id={p.id}
            style={{ left: `${p.x}%`, top: `${p.y}%`, width: `${p.w}%`, opacity: Math.min(1, p.age * 8, (p.life - p.age) * 6) }}
            aria-label={p.fish ? 'fish' : 'plastic'}
          >
            <img src={p.src} alt="" draggable={false} style={{ transform: `scaleX(${p.vx > 0 ? -1 : 1})` }} />
          </button>
        ))}
        {flash && <span className={`reef__flash ${flash.good ? 'is-good' : 'is-bad'}`} style={{ left: `${flash.x}%`, top: `${flash.y}%` }}>{flash.good ? '+1' : '✗'}</span>}
      </div>
    </div>
  );
}
