import { useMemo, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { BackdropFade, rand, useKeys, useLoop, useOnce } from './kit';

// ---------------------------------------------------------------- Fill Don't Spill (goal)

const ART = '/games/africa';
/** Small stones from the supplied rock sheet, with their width/height ratios. */
const STONES: [string, number][] = [[0, 200 / 107], [1, 200 / 131], [2, 120 / 68], [3, 138 / 56], [4, 72 / 40], [5, 66 / 34]].map(([i, r]) => [`${ART}/stone-${i}.webp`, r]);
/** The water pot sprite, 36 wide, with its base at the pivot (0, 0) on top of the head. */
const POT = { w: 36, h: 36 / (202 / 240) };
const POT_Y = -POT.h;
/** Where each Iba's head starts within its 70-unit sprite (clips and buns reach higher on some). */
const HEAD_TOP: Record<string, number> = { giba: 11.6, hiba: 7.7, miba: 11.1, shuba: 2.2, siba: 11.6, viba: 4.9 };
/** Rim lips and the water opening, measured on the 202×240 sprite. */
const LIP = { x: (159 / 202) * POT.w - POT.w / 2, y: POT_Y + (12 / 240) * POT.h };
const MOUTH = { cx: (102 / 202) * POT.w - POT.w / 2, cy: POT_Y + (16.5 / 240) * POT.h, rx: (42 / 202) * POT.w, ry: (9.5 / 240) * POT.h };

/** A quadratic water ribbon from the pot's lip to the ground, tapering wider as it falls. */
function stream(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w0: number, w1: number) {
  const left: string[] = [], right: string[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    const dx = 2 * u * (cx - x0) + 2 * t * (x1 - cx), dy = 2 * u * (cy - y0) + 2 * t * (y1 - cy);
    const n = Math.hypot(dx, dy) || 1, w = (w0 + (w1 - w0) * t) / 2;
    // Facet wobble keeps it low-poly rather than a perfect tube.
    const j = i % 2 ? 0.6 : -0.4;
    left.push(`${x - (dy / n) * (w + j)},${y + (dx / n) * (w + j)}`);
    right.unshift(`${x + (dy / n) * (w - j)},${y - (dx / n) * (w - j)}`);
  }
  return [...left, ...right].join(' ');
}
/** The path scrolls 12 world units per metre; 100 m plus one screen of scenery. */
const PATH_LEN = 100 * 12 + 600;

export function WaterCarrier({ onFinish, me }: GameProps) {
  const [dist, setDist] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [water, setWater] = useState(100);
  const v = useRef(0), th = useRef(0), t = useRef(0);
  const held = useKeys();
  const push = useRef(0);
  const { finish, done } = useOnce(onFinish);
  const ground = (x: number) => 230 + Math.sin(x / 70) * 14 + Math.sin(x / 23) * 6;
  // Small stones scattered at random along the path, different every run.
  const rocks = useMemo(() => Array.from({ length: 16 }, (_, i) => {
    const [src, ratio] = STONES[Math.floor(Math.random() * STONES.length)];
    const w = rand(18, 32);
    return { id: i, src, wx: 300 + (i + rand(0.1, 0.9)) * ((PATH_LEN - 300) / 16), w, h: w / ratio };
  }), []);
  // The Iba steps up and over any stone passing under its feet, with a small walking bob.
  const lift = rocks.reduce((m, r) => {
    const dx = (r.wx - dist * 12 - 230) / (r.w / 2 + 10);
    return Math.abs(dx) < 1 ? Math.max(m, r.h * 0.75 * (Math.cos(dx * Math.PI) + 1) / 2) : m;
  }, 0);
  const bob = Math.abs(Math.sin(t.current * 8)) * 2;
  const baseY = ground(230 + dist * 12) - 70 - lift - bob;
  const headY = -6 + (HEAD_TOP[me] ?? 8) + 2;
  // Where the low lip of the tilted pot is, in scene coordinates, and how hard it's pouring.
  const side = Math.sign(tilt) || 1;
  const spilling = Math.abs(tilt) > 24 && water > 0;
  const pour = Math.min(1, Math.max(0.2, (Math.abs(tilt) - 24) / 18));
  const rad = (tilt * Math.PI) / 180, lx = side * LIP.x, ly = LIP.y;
  const lip = { x: 230 + lx * Math.cos(rad) - ly * Math.sin(rad), y: baseY + headY + lx * Math.sin(rad) + ly * Math.cos(rad) };
  // Water leaves the lip moving outward, then gravity curves it down.
  const arc = { x: lip.x + side * (12 + pour * 14), y: lip.y - 3 };
  const landX = lip.x + side * (20 + pour * 18);
  const landY = ground(landX + dist * 12) + 2;

  useLoop((dt) => {
    if (done.current) return;
    t.current += dt;
    const d = dist + dt * 4;
    // The path's slope and little rocks shove the pot; your input pushes back.
    const slope = Math.cos((d * 12) / 70) * 0.9 + Math.cos((d * 12) / 23) * 0.6;
    const input = (held.current.has('ArrowLeft') ? -1 : 0) + (held.current.has('ArrowRight') ? 1 : 0) + push.current;
    v.current += (slope * 26 + Math.sin(t.current * 3.1) * 10 + input * 70 - th.current * 1.2) * dt;
    v.current *= 0.97;
    th.current += v.current * dt;
    setTilt(th.current);
    if (Math.abs(th.current) > 24) setWater((w) => {
      const n = Math.max(0, w - (Math.abs(th.current) - 24) * dt * 3);
      if (n <= 0) finish(false);
      return n;
    });
    setDist(d);
    if (d >= 100) finish(water >= 30, water >= 80 ? 10 : water >= 50 ? 5 : 0);
  });

  return (
    <div className="mg mg--desert">
      {/* The second half of the walk turns from dry desert to green savanna. */}
      <BackdropFade src={`${ART}/savanna.jpg`} amount={(dist - 50) / 50} live />
      <div className="mg__stats"><span>🏺 water {Math.round(water)}%</span><span className="small">Keep the pot level with ← → (or hold the buttons). Deliver at least 30%.</span><span>{Math.round(dist)}m / 100m</span></div>
      <svg viewBox="0 0 600 300" className="mg-svg">
        <defs>
          <linearGradient id="carrier-ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8a5530" />
            <stop offset="1" stopColor="#5c3519" />
          </linearGradient>
          {/* Soften the path's edges so it blends into the backdrop instead of ending in a box. */}
          <linearGradient id="carrier-fade-x" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity={0} /><stop offset="0.05" stopColor="#fff" /><stop offset="0.95" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="carrier-fade-y" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.92" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity={0} />
          </linearGradient>
          <mask id="carrier-mask-x"><rect width="600" height="300" fill="url(#carrier-fade-x)" /></mask>
          <mask id="carrier-mask-y"><rect width="600" height="300" fill="url(#carrier-fade-y)" /></mask>
        </defs>
        <g mask="url(#carrier-mask-x)"><g mask="url(#carrier-mask-y)">
        {rocks.map((r) => {
          const x = r.wx - dist * 12;
          if (x < -r.w || x > 600 + r.w) return null;
          return <image key={r.id} href={r.src} x={x - r.w / 2} y={ground(r.wx) - r.h + r.h * 0.18} width={r.w} height={r.h} />;
        })}
        <path d={`M0 300 ${Array.from({ length: 61 }, (_, i) => `L${i * 10} ${ground(i * 10 + dist * 12)}`).join(' ')} L600 300 Z`} fill="url(#carrier-ground)" />
        <path d={`M0 ${ground(dist * 12)} ${Array.from({ length: 61 }, (_, i) => `L${i * 10} ${ground(i * 10 + dist * 12)}`).join(' ')}`} fill="none" stroke="#b07a45" strokeWidth={3} strokeLinejoin="round" />
        </g></g>
        <rect x={20} y={20} width={560 * Math.max(0, Math.min(1, dist / 100))} height={6} rx={3} fill="#5fb7d9" />
        <circle cx={580} cy={23} r={9} fill="#5fb7d9" />
        <g transform={`translate(230 ${baseY})`}>
          <image href={`/ibas/${me}.png`} x={-34} y={-6} width={70} height={70} />
          <g transform={`translate(0 ${headY}) rotate(${tilt})`}>
            <image href={`${ART}/pot.webp`} x={-POT.w / 2} y={POT_Y} width={POT.w} height={POT.h} />
            {/* The water in the mouth darkens away as the pot empties. */}
            <ellipse cx={MOUTH.cx} cy={MOUTH.cy} rx={MOUTH.rx} ry={MOUTH.ry} fill="#5a2c16" opacity={(1 - water / 100) * 0.9} />
          </g>
        </g>
        {spilling && (
          <g className="spill">
            {/* Faceted puddle where it lands: two tones, like the low-poly reference. */}
            <polygon points={`${landX - 14 - pour * 10},${landY + 1} ${landX - 6},${landY - 3} ${landX + 7},${landY - 2.5} ${landX + 15 + pour * 10},${landY + 1} ${landX + 6},${landY + 4} ${landX - 9},${landY + 3.5}`} fill="#3f96d4" className="spill__puddle" />
            <polygon points={`${landX - 7},${landY} ${landX},${landY - 2} ${landX + 8},${landY - 1} ${landX + 2},${landY + 2}`} fill="#8fd6f6" className="spill__puddle" />
            <polygon points={stream(lip.x, lip.y, arc.x, arc.y, landX, landY, 5 + pour * 3, 8 + pour * 6)} fill="#3f96d4" />
            <polygon points={stream(lip.x, lip.y, arc.x, arc.y, landX, landY, 2.4 + pour * 1.5, 3.5 + pour * 3)} fill="#8fd6f6" opacity={0.9} />
            <path d={`M${lip.x} ${lip.y} Q${arc.x} ${arc.y} ${landX} ${landY}`} fill="none" stroke="#e8f9ff" strokeWidth={1.1} strokeDasharray="4 7" className="spill__flow" />
            {/* Droplets breaking off the stream and bouncing up from the splash. */}
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <path key={i} d="M0 -3.2 L2.2 0.4 L0 3 L-2.2 0.4 Z" fill={i % 2 ? '#8fd6f6' : '#4aa8e0'} className="spill__drop"
                style={{ transform: `translate(${landX + side * (i < 3 ? -6 - i * 2 : 6 + (i - 3) * 5)}px, ${i < 3 ? (lip.y + landY) / 2 + i * 6 : landY - 6 - (i - 3) * 4}px)`, animationDelay: `${i * 0.11}s` }} />
            ))}
          </g>
        )}
        <g transform="translate(300 60)">
          <rect x={-80} y={-6} width={160} height={12} rx={6} fill="#fff8e8" opacity={0.7} />
          <rect x={-40} y={-6} width={80} height={12} fill="#7bd389" opacity={0.7} />
          <circle cx={Math.max(-80, Math.min(80, tilt * 1.6))} cy={0} r={8} fill={Math.abs(tilt) > 24 ? '#e0573f' : '#2a2140'} />
        </g>
      </svg>
      <div className="pad">
        {[-1, 1].map((d) => (
          <button key={d} className="btn btn--sm" onPointerDown={() => (push.current = d)} onPointerUp={() => (push.current = 0)} onPointerLeave={() => (push.current = 0)}>{d < 0 ? '← lean' : 'lean →'}</button>
        ))}
      </div>
    </div>
  );
}
