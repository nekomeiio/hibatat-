import { useMemo, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { Pad, useKeys, useLoop, useOnce } from './kit';
import { Timer, useCountdown } from './useCountdown';

// ---------------------------------------------------------------- The Water Carrier (goal)

export function WaterCarrier({ onFinish, me }: GameProps) {
  const [dist, setDist] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [water, setWater] = useState(100);
  const v = useRef(0), th = useRef(0), t = useRef(0);
  const held = useKeys();
  const push = useRef(0);
  const { finish, done } = useOnce(onFinish);
  const ground = (x: number) => 230 + Math.sin(x / 70) * 14 + Math.sin(x / 23) * 6;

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
      <div className="mg__stats"><span>🏺 water {Math.round(water)}%</span><span className="small">Keep the pot level with ← → (or hold the buttons). Deliver at least 30%.</span><span>{Math.round(dist)}m / 100m</span></div>
      <svg viewBox="0 0 600 300" className="mg-svg">
        <path d={`M0 300 ${Array.from({ length: 61 }, (_, i) => `L${i * 10} ${ground(i * 10 + dist * 12)}`).join(' ')} L600 300 Z`} fill="#e0a95a" />
        {[0, 1, 2, 3].map((i) => { const rx = ((i * 190 - dist * 12) % 760 + 760) % 760 - 80; return <path key={i} d={`M${rx} ${ground(rx + dist * 12) - 2} l10 -14 l14 4 l4 10 Z`} fill="#a8957a" />; })}
        <rect x={20} y={20} width={560 * (dist / 100)} height={6} rx={3} fill="#5fb7d9" />
        <circle cx={580} cy={23} r={9} fill="#5fb7d9" />
        <g transform={`translate(230 ${ground(230 + dist * 12) - 70})`}>
          <image href={`/ibas/${me}.png`} x={-34} y={-6} width={70} height={70} />
          <g transform={`rotate(${tilt} 0 -4)`}>
            <path d="M-20 -4 Q-24 -36 0 -40 Q24 -36 20 -4 Z" fill="#b5653a" />
            <ellipse cx={0} cy={-38} rx={12} ry={4} fill="#7fc7e8" opacity={water / 100} />
            {Math.abs(tilt) > 24 && <path d={`M${Math.sign(tilt) * 14} -36 q${Math.sign(tilt) * 12} 10 ${Math.sign(tilt) * 10} 30`} stroke="#7fc7e8" strokeWidth={4} fill="none" />}
          </g>
        </g>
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

// ---------------------------------------------------------------- Beat the Heat (timed)

const HEAT_TIME = 30, COLS = 6;

export function BeatHeat({ onFinish, me }: GameProps) {
  const [col, setCol] = useState(0);
  const [shade, setShade] = useState<number[]>([1, 4]);
  const [warn, setWarn] = useState<number[]>([]);
  const [burn, setBurn] = useState<number[]>([]);
  const [heat, setHeat] = useState(0);
  const phase = useRef(1.4), colRef = useRef(0), shadeRef = useRef([1, 4]), shadeT = useRef(6), warnRef = useRef<number[]>([]);
  colRef.current = col;
  const { finish, done } = useOnce(onFinish);
  const left = useCountdown(HEAT_TIME, () => finish(true, heat === 0 ? 10 : 0));
  const move = (d: number) => setCol((c) => Math.max(0, Math.min(COLS - 1, c + d)));
  useKeys((k) => (k === 'ArrowLeft' ? move(-1) : k === 'ArrowRight' ? move(1) : null));

  useLoop((dt) => {
    if (done.current) return;
    shadeT.current -= dt;
    if (shadeT.current <= 0) {
      // Shade shifts as the sun moves across the sky.
      shadeT.current = 6;
      const a = Math.floor(Math.random() * COLS);
      shadeRef.current = [a, (a + 2 + Math.floor(Math.random() * 3)) % COLS];
      setShade(shadeRef.current);
    }
    phase.current -= dt;
    if (phase.current <= 0) {
      if (!warnRef.current.length) {
        const n = 3 + Math.floor(Math.random() * 2);
        warnRef.current = [...Array(COLS).keys()].sort(() => Math.random() - 0.5).slice(0, n);
        setWarn(warnRef.current);
        setBurn([]);
        phase.current = 1.1;
      } else {
        const struck = warnRef.current;
        setBurn(struck);
        setWarn([]);
        warnRef.current = [];
        if (struck.includes(colRef.current) && !shadeRef.current.includes(colRef.current)) {
          setHeat((h) => { if (h + 1 >= 3) finish(false); return h + 1; });
        }
        phase.current = 1.1;
      }
    }
  });

  const cx = (i: number) => 60 + i * 96;
  return (
    <div className="mg mg--desert">
      <Timer left={left} total={HEAT_TIME} />
      <div className="mg__stats"><span>🔥 heat {heat}/3</span><span className="small">Red columns are about to be hit. Reach shade (rock or tree) or a safe column.</span></div>
      <svg viewBox="0 0 600 300" className="mg-svg">
        <rect width="600" height="300" fill="#ffe2a8" />
        <circle cx={540} cy={40} r={26} fill="#ffcf5c" />
        {[...Array(COLS).keys()].map((i) => (
          <g key={i} onPointerDown={() => setCol(i)} style={{ cursor: 'pointer' }}>
            <rect x={cx(i) - 46} y={0} width={92} height={300} fill={burn.includes(i) ? '#ff7a3c' : warn.includes(i) ? '#ffb38a' : 'transparent'} opacity={burn.includes(i) ? 0.75 : 0.5} className={warn.includes(i) ? 'lp-pulse' : ''} />
            {shade.includes(i) && (i % 2
              ? <g><rect x={cx(i) - 4} y={178} width={8} height={60} fill="#6b4428" /><polygon points={`${cx(i) - 40},${185} ${cx(i)},${160} ${cx(i) + 40},${185}`} fill="#7fae3a" /></g>
              : <polygon points={`${cx(i) - 36},240 ${cx(i) - 24},200 ${cx(i) + 10},190 ${cx(i) + 34},240`} fill="#a8957a" />)}
          </g>
        ))}
        <rect y={238} width={600} height={62} fill="#e0a95a" />
        <image href={`/ibas/${me}.png`} x={cx(col) - 32} y={176} width={64} height={64} className={burn.includes(col) && !shade.includes(col) ? 'mg-wobble' : ''} />
      </svg>
      <Pad onDir={(k) => move(k === 'ArrowLeft' ? -1 : 1)} keys={['ArrowLeft', 'ArrowRight']} />
    </div>
  );
}

// ---------------------------------------------------------------- The Last Water Source (goal)

const GW = 9, GH = 6;
type Cell = 'sand' | 'rock';

function makeDesert() {
  for (let attempt = 0; attempt < 50; attempt++) {
    const grid: Cell[][] = Array.from({ length: GH }, () => Array.from({ length: GW }, () => (Math.random() < 0.22 ? 'rock' : 'sand')));
    grid[2][0] = 'sand'; grid[3][GW - 1] = 'sand';
    // Make sure there's a rock-free path from the start to the spring.
    const seen = new Set(['2,0']); const q: [number, number][] = [[2, 0]];
    while (q.length) {
      const [r, c] = q.shift()!;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr, nc = c + dc, k = `${nr},${nc}`;
        if (grid[nr]?.[nc] === 'sand' && !seen.has(k)) { seen.add(k); q.push([nr, nc]); }
      }
    }
    if (seen.has(`3,${GW - 1}`)) return grid;
  }
  return Array.from({ length: GH }, () => Array.from({ length: GW }, (): Cell => 'sand'));
}

export function LastWater({ onFinish, me }: GameProps) {
  const grid = useMemo(makeDesert, []);
  const placePits = (avoid: [number, number]) => {
    const pits = new Set<string>();
    while (pits.size < 7) {
      const r = Math.floor(Math.random() * GH), c = 1 + Math.floor(Math.random() * (GW - 2));
      if (grid[r][c] === 'sand' && !(r === avoid[0] && c === avoid[1])) pits.add(`${r},${c}`);
    }
    return pits;
  };
  const [pos, setPos] = useState<[number, number]>([2, 0]);
  const [pits, setPits] = useState(() => placePits([2, 0]));
  const [sips, setSips] = useState(18);
  const [moves, setMoves] = useState(0);
  const [note, setNote] = useState('Reach the spring before your canteen runs dry.');
  const { finish, done } = useOnce(onFinish);

  const step = (dr: number, dc: number) => {
    if (done.current) return;
    const [r, c] = pos, nr = r + dr, nc = c + dc;
    if (grid[nr]?.[nc] !== 'sand') return;
    let s = sips - 1;
    const m = moves + 1;
    if (pits.has(`${nr},${nc}`)) {
      s -= 2;
      setNote('A sand pit! You scramble back out, thirstier.');
    } else {
      setPos([nr, nc]);
      if (nr === 3 && nc === GW - 1) return finish(true, Math.max(0, s - 4));
      setNote(m % 4 === 0 ? 'A sandstorm shifts the dunes — the pits have moved!' : 'Keep going…');
    }
    if (m % 4 === 0) setPits(placePits([nr, nc]));
    setMoves(m);
    setSips(s);
    if (s <= 0) finish(false);
  };
  const dir: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  useKeys((k) => dir[k] && step(...dir[k]));

  return (
    <div className="mg mg--desert">
      <div className="mg__stats"><span>🫗 canteen {Math.max(0, sips)}</span><span className="small">{note}</span><span>storm in {4 - (moves % 4)}</span></div>
      <div className="grid-board" style={{ gridTemplateColumns: `repeat(${GW}, 1fr)` }}>
        {grid.flatMap((row, r) => row.map((cell, c) => {
          const here = pos[0] === r && pos[1] === c;
          const adj = Math.abs(pos[0] - r) + Math.abs(pos[1] - c) === 1;
          const pit = pits.has(`${r},${c}`);
          return (
            <button key={`${r}-${c}`} className={`cell cell--sand ${cell === 'rock' ? 'cell--rock' : ''} ${pit ? 'cell--pit' : ''} ${adj ? 'is-adj' : ''}`} onClick={() => adj && step(r - pos[0], c - pos[1])} aria-label={pit ? 'sand pit' : cell}>
              {here ? <img className="cell__me" src={`/ibas/${me}.png`} alt="you" /> : r === 3 && c === GW - 1 ? '💧' : cell === 'rock' ? '🪨' : ''}
            </button>
          );
        }))}
      </div>
      <Pad onDir={(k) => dir[k] && step(...dir[k])} />
    </div>
  );
}
