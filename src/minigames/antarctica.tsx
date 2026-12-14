import { useMemo, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { Pad, rand, useKeys, useLoop, useOnce, usePartners } from './kit';
import { Timer, useCountdown } from './useCountdown';

// ---------------------------------------------------------------- Habitat Match (relaxed)

const HABITATS = [
  { animal: 'Adélie penguin', icon: '🐧', habitat: 'Rocky beach rookery', hint: 'They build nests from pebbles on ice-free ground.', x: 90, y: 230, c: '#9a948c' },
  { animal: 'Emperor penguin', icon: '🐧', habitat: 'Winter sea ice', hint: 'They breed on frozen sea ice through the polar night.', x: 250, y: 250, c: '#e9f4fa' },
  { animal: 'Weddell seal', icon: '🦭', habitat: 'Breathing holes in fast ice', hint: 'They keep holes open in the ice with their teeth.', x: 400, y: 228, c: '#cfe3ee' },
  { animal: 'Krill', icon: '🦐', habitat: 'Under the sea ice', hint: 'They graze algae growing beneath the ice.', x: 548, y: 246, c: '#3f86b8' },
  { animal: 'Snow petrel', icon: '🕊️', habitat: 'Inland cliffs', hint: 'They nest on rock cliffs poking through the ice.', x: 170, y: 120, c: '#7d8a95' },
  { animal: 'Humpback whale', icon: '🐋', habitat: 'Open ocean', hint: 'They feed on krill in summer in ice-free water.', x: 470, y: 120, c: '#2f6fb0' },
];

export function HabitatMatch({ onFinish }: GameProps) {
  const order = useMemo(() => HABITATS.map((_, i) => i).sort(() => Math.random() - 0.5), []);
  const [sel, setSel] = useState<number | null>(null);
  const [placed, setPlaced] = useState<number[]>([]);
  const [tries, setTries] = useState(0);
  const [hint, setHint] = useState('Pick an animal, then tap where it lives.');
  const { finish } = useOnce(onFinish);
  const choose = (h: number) => {
    if (sel === null || placed.includes(h)) return;
    setTries((t) => t + 1);
    if (h === sel) {
      const n = [...placed, h];
      setPlaced(n);
      setSel(null);
      setHint(`Yes! ${HABITATS[h].hint}`);
      if (n.length === HABITATS.length) setTimeout(() => finish(true, Math.max(0, 10 - (tries + 1 - HABITATS.length) * 2)), 700);
    } else setHint(`Not quite — ${HABITATS[sel].hint}`);
  };
  return (
    <div className="mg mg--ice">
      <div className="mg__stats"><span>🧭 {placed.length}/{HABITATS.length}</span><span className="small">{hint}</span></div>
      <div className="chips">
        {order.map((i) => (
          <button key={i} className={`chip chip--light ${sel === i ? 'is-active' : ''}`} disabled={placed.includes(i)} onClick={() => setSel(i)}>{HABITATS[i].icon} {HABITATS[i].animal}</button>
        ))}
      </div>
      <svg viewBox="0 0 600 320" className="mg-svg">
        <rect width="600" height="320" fill="#dff3ff" />
        <polygon points="0,170 80,90 150,120 220,70 300,140 600,150 600,320 0,320" fill="#f4fbff" />
        <rect y={200} width={600} height={120} fill="#5fa8d9" opacity={0.6} />
        {HABITATS.map((h, i) => (
          <g key={i} onPointerDown={() => choose(i)} style={{ cursor: sel !== null ? 'pointer' : 'default' }}>
            <ellipse cx={h.x} cy={h.y} rx={62} ry={30} fill={h.c} stroke={sel !== null && !placed.includes(i) ? '#ffd36b' : 'transparent'} strokeWidth={3} strokeDasharray="6 4" />
            <text x={h.x} y={h.y + 44} fontSize={12} textAnchor="middle" fill="#1d3a52" fontWeight={700}>{h.habitat}</text>
            {placed.includes(i) && <text x={h.x} y={h.y + 9} fontSize={30} textAnchor="middle">{h.icon}</text>}
          </g>
        ))}
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- Save the Chicks (timed, co-op)

const CHICK_TIME = 30;
type Chick = { id: number; x: number; y: number; vx: number; vy: number; lost: boolean };

export function SaveChicks({ onFinish, partners }: GameProps) {
  const [chicks, setChicks] = useState<Chick[]>(() => Array.from({ length: 5 + partners.length }, (_, i) => ({ id: i, x: Math.cos(i) * 40, y: Math.sin(i) * 25, vx: 0, vy: 0, lost: false })));
  const [radius, setRadius] = useState(150);
  const elapsed = useRef(0);
  const { finish, done } = useOnce(onFinish);
  const lost = chicks.filter((c) => c.lost).length;
  const left = useCountdown(CHICK_TIME, () => finish(lost <= 1, lost === 0 ? 10 : 0));

  useLoop((dt) => {
    if (done.current) return;
    elapsed.current += dt;
    const r = 150 - (elapsed.current / CHICK_TIME) * 80;
    setRadius(r);
    setChicks((cs) => cs.map((c) => {
      if (c.lost) return c;
      // Curious chicks wander, drifting outward toward the shiny water.
      // Velocities are in px/s: a random waddle plus a gentle pull toward the edge.
      const d = Math.hypot(c.x, c.y) || 1;
      const vx = (c.vx + (rand(-1, 1) * 120 + (c.x / d) * 40) * dt) * (1 - 1.6 * dt);
      const vy = (c.vy + (rand(-1, 1) * 120 + (c.y / d) * 40) * dt) * (1 - 1.6 * dt);
      const nx = c.x + vx * dt, ny = c.y + vy * dt * 0.6;
      if (Math.hypot(nx, ny / 0.6) > r) {
        setTimeout(() => setChicks((all) => { const n = all.filter((a) => a.lost).length; if (n >= 2) finish(false); return all; }), 0);
        return { ...c, x: nx, y: ny, lost: true };
      }
      return { ...c, x: nx, y: ny, vx, vy };
    }));
  });
  const gather = (id: number) => setChicks((cs) => cs.map((c) => (c.id === id && !c.lost ? { ...c, x: rand(-12, 12), y: rand(-8, 8), vx: 0, vy: 0 } : c)));
  usePartners(partners, 2600, () => {
    const far = [...chicks].filter((c) => !c.lost).sort((a, b) => Math.hypot(b.x, b.y) - Math.hypot(a.x, a.y))[0];
    if (far) gather(far.id);
  });

  return (
    <div className="mg mg--ice">
      <Timer left={left} total={CHICK_TIME} />
      <div className="mg__stats"><span>🐣 safe {chicks.length - lost}/{chicks.length}</span><span className="small">The ice is melting. Tap wandering chicks to bring them back to the middle.</span></div>
      <svg viewBox="-300 -160 600 320" className="mg-svg">
        <rect x={-300} y={-160} width={600} height={320} fill="#3f86b8" />
        <ellipse cx={0} cy={6} rx={radius + 8} ry={(radius + 8) * 0.6} fill="#8fc6e2" />
        <ellipse cx={0} cy={0} rx={radius} ry={radius * 0.6} fill="#f4fbff" />
        {[-40, 0, 40].map((x) => <g key={x}><ellipse cx={x} cy={-10} rx={10} ry={16} fill="#1d2433" /><ellipse cx={x + 2} cy={-8} rx={6} ry={11} fill="#fff" /></g>)}
        {chicks.map((c) => !c.lost && (
          <g key={c.id} onPointerDown={() => gather(c.id)} style={{ cursor: 'pointer' }}>
            <circle cx={c.x} cy={c.y} r={16} fill="transparent" />
            <ellipse cx={c.x} cy={c.y} rx={8} ry={10} fill="#9aa3ad" />
            <circle cx={c.x} cy={c.y - 9} r={6} fill="#7d8a95" />
            <circle cx={c.x + 2} cy={c.y - 10} r={1.3} fill="#1d2433" />
          </g>
        ))}
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- Melting Platforms (goal)

const FW = 8, FH = 4;
type Floe = { alive: boolean; thin: boolean; melt: number | null };

function makeFloes(): Floe[][] {
  for (let a = 0; a < 40; a++) {
    const g: Floe[][] = Array.from({ length: FH }, () => Array.from({ length: FW }, () => ({ alive: Math.random() < 0.72, thin: Math.random() < 0.3, melt: null })));
    for (let r = 0; r < FH; r++) { g[r][0] = { alive: true, thin: false, melt: null }; g[r][FW - 1] = { alive: true, thin: false, melt: null }; }
    const seen = new Set<string>(); const q: [number, number][] = [];
    for (let r = 0; r < FH; r++) { q.push([r, 0]); seen.add(`${r},0`); }
    while (q.length) {
      const [r, c] = q.shift()!;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (g[nr]?.[nc]?.alive && !seen.has(`${nr},${nc}`)) { seen.add(`${nr},${nc}`); q.push([nr, nc]); }
      }
    }
    if ([...seen].some((k) => k.endsWith(`,${FW - 1}`))) return g;
  }
  return Array.from({ length: FH }, () => Array.from({ length: FW }, () => ({ alive: true, thin: false, melt: null })));
}

export function MeltingPlatforms({ onFinish, me }: GameProps) {
  const [floes, setFloes] = useState(makeFloes);
  const [pos, setPos] = useState<[number, number]>([1, 0]);
  const [falls, setFalls] = useState(0);
  const posRef = useRef(pos);
  posRef.current = pos;
  const { finish, done } = useOnce(onFinish);

  const floesRef = useRef(floes);
  floesRef.current = floes;
  useLoop((dt) => {
    if (done.current) return;
    const g = floesRef.current;
    if (!g.some((row) => row.some((f) => f.melt !== null && f.alive))) return;
    let fell = false;
    const n = g.map((row, r) => row.map((f, c) => {
      if (f.melt === null || !f.alive) return f;
      const m = f.melt - dt;
      if (m > 0) return { ...f, melt: m };
      if (posRef.current[0] === r && posRef.current[1] === c && c !== 0 && c !== FW - 1) fell = true;
      return { ...f, alive: false, melt: null };
    }));
    if (fell) {
      setFalls((x) => x + 1);
      const fresh = makeFloes();
      floesRef.current = fresh;
      setFloes(fresh);
      setPos([1, 0]);
      return;
    }
    floesRef.current = n;
    setFloes(n);
  });

  const step = (dr: number, dc: number) => {
    if (done.current) return;
    const [r, c] = pos, nr = r + dr, nc = c + dc;
    const f = floes[nr]?.[nc];
    if (!f || !f.alive) return;
    setPos([nr, nc]);
    if (nc === FW - 1) return finish(true, Math.max(0, 10 - falls * 3));
    if (nc !== 0 && f.melt === null) setFloes((g) => g.map((row, rr) => row.map((x, cc) => (rr === nr && cc === nc ? { ...x, melt: x.thin ? 0.9 : 1.8 } : x))));
  };
  const dir: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  useKeys((k) => dir[k] && step(...dir[k]));

  return (
    <div className="mg mg--ice">
      <div className="mg__stats"><span>🧊 falls {falls}</span><span className="small">Floes melt soon after you step on them — thin, cracked ones even faster. Keep moving!</span></div>
      <div className="grid-board grid-board--ice" style={{ gridTemplateColumns: `repeat(${FW}, 1fr)` }}>
        {floes.flatMap((row, r) => row.map((f, c) => {
          const here = pos[0] === r && pos[1] === c;
          const adj = Math.abs(pos[0] - r) + Math.abs(pos[1] - c) === 1;
          const shore = c === 0 || c === FW - 1;
          return (
            <button key={`${r}-${c}`} className={`cell floe ${f.alive ? '' : 'floe--gone'} ${f.thin ? 'floe--thin' : ''} ${shore ? 'floe--shore' : ''} ${adj && f.alive ? 'is-adj' : ''}`}
              style={f.melt !== null ? { opacity: 0.35 + (f.melt / (f.thin ? 0.9 : 1.8)) * 0.65 } : undefined}
              onClick={() => adj && step(r - pos[0], c - pos[1])} aria-label={f.alive ? 'floe' : 'water'}>
              {here && <img className="cell__me" src={`/ibas/${me}.png`} alt="you" />}
            </button>
          );
        }))}
      </div>
      <Pad onDir={(k) => dir[k] && step(...dir[k])} />
    </div>
  );
}

// ---------------------------------------------------------------- Penguin Egg Balance (goal)

export function EggBalance({ onFinish }: GameProps) {
  const [x, setX] = useState(0);
  const [wobble, setWobble] = useState(0);
  const [t, setT] = useState(0);
  const speed = useRef(0), holding = useRef(false), xRef = useRef(0);
  const held = useKeys();
  const { finish, done } = useOnce(onFinish);
  const LEN = 100;
  // Slippery stretches and cracks that open and close as the bridge melts.
  const slick = [[14, 24], [40, 50], [70, 82]];
  const cracks = [{ at: 31, period: 3.2, off: 0 }, { at: 60, period: 2.6, off: 1.1 }, { at: 90, period: 3, off: 0.4 }];
  const open = (c: { period: number; off: number }, time: number) => ((time + c.off) % c.period) < c.period * 0.45;
  /** Cracks glint for a moment before they open, so you can time your crossing. */
  const warning = (c: { period: number; off: number }, time: number) => ((time + c.off) % c.period) > c.period - 1.2;

  useLoop((dt) => {
    if (done.current) return;
    const time = t + dt;
    setT(time);
    const go = holding.current || held.current.has(' ') || held.current.has('ArrowRight');
    const onSlick = slick.some(([a, b]) => xRef.current >= a && xRef.current <= b);
    const acc = go ? 8 : onSlick ? -3 : -20;
    const prev = speed.current;
    speed.current = Math.max(0, Math.min(10, speed.current + acc * dt));
    xRef.current += speed.current * dt;
    setX(xRef.current);
    setWobble((w) => {
      const jerk = Math.abs(speed.current - prev) / dt;
      const n = Math.max(0, w + (onSlick && speed.current > 5 ? 40 : 0) * dt + jerk * 0.6 * dt - 18 * dt);
      if (n >= 100) finish(false);
      return Math.min(100, n);
    });
    for (const c of cracks) if (Math.abs(xRef.current - c.at) < 1.1 && open(c, time)) finish(false);
    if (xRef.current >= LEN) finish(true, wobble < 40 ? 10 : 0);
  });

  const px = (v: number) => 40 + (v / LEN) * 520;
  return (
    <div className="mg mg--ice" onPointerDown={() => (holding.current = true)} onPointerUp={() => (holding.current = false)} onPointerLeave={() => (holding.current = false)}>
      <div className="mg__stats"><span>🥚 wobble {Math.round(wobble)}%</span><span className="small">Hold to waddle (or Space). Ease off before slick ice, and wait for cracks to close.</span><span>{Math.round(Math.min(100, x))}%</span></div>
      <svg viewBox="0 0 600 260" className="mg-svg">
        <rect width="600" height="260" fill="#3f86b8" />
        <rect x={30} y={150} width={540} height={26} fill="#f4fbff" />
        {slick.map(([a, b]) => <rect key={a} x={px(a)} y={150} width={px(b) - px(a)} height={26} fill="#bfe6f8" className="lp-pulse" />)}
        {cracks.map((c) => <rect key={c.at} x={px(c.at) - 10} y={148} width={20} height={30} fill={open(c, t) ? '#1f5f8f' : warning(c, t) ? '#7fb8d8' : '#d8eef9'} className={warning(c, t) ? 'lp-blink' : ''} />)}
        <g transform={`translate(${px(x)} 150)`}>
          <ellipse cx={0} cy={-26} rx={14} ry={24} fill="#1d2433" />
          <ellipse cx={3} cy={-22} rx={9} ry={18} fill="#fff" />
          <polygon points="6,-44 14,-42 6,-38" fill="#ffb347" />
          <g transform={`rotate(${Math.sin(t * 9) * wobble * 0.5} 0 -2)`}><ellipse cx={0} cy={-6} rx={7} ry={9} fill="#f4efe2" stroke="#c9b98a" /></g>
        </g>
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- Ice Stacking (relaxed)

export function IceStacking({ onFinish }: GameProps) {
  const GOAL = 10;
  const [stack, setStack] = useState<{ x: number; w: number }[]>([{ x: 200, w: 200 }]);
  const [cx, setCx] = useState(0);
  const [perfect, setPerfect] = useState(0);
  const [falling, setFalling] = useState<{ x: number; w: number; y: number } | null>(null);
  const dirRef = useRef(1), xRef = useRef(0);
  const { finish, done } = useOnce(onFinish);
  const top = stack[stack.length - 1];

  useLoop((dt) => {
    if (done.current) return;
    xRef.current += dirRef.current * dt * (180 + stack.length * 14);
    if (xRef.current < 0 || xRef.current + top.w > 600) dirRef.current *= -1;
    xRef.current = Math.max(0, Math.min(600 - top.w, xRef.current));
    setCx(xRef.current);
    if (falling) setFalling((f) => (f && f.y < 400 ? { ...f, y: f.y + dt * 400 } : null));
  });

  const drop = () => {
    if (done.current) return;
    const a = Math.max(xRef.current, top.x), b = Math.min(xRef.current + top.w, top.x + top.w);
    if (b - a <= 4) { setFalling({ x: xRef.current, w: top.w, y: 40 }); return; }
    const exact = Math.abs(xRef.current - top.x) < 6;
    const block = exact ? { x: top.x, w: top.w } : { x: a, w: b - a };
    if (exact) setPerfect((p) => p + 1);
    else setFalling({ x: xRef.current < top.x ? xRef.current : b, w: top.w - (b - a), y: 40 });
    const n = [...stack, block];
    setStack(n);
    xRef.current = 0; dirRef.current = 1;
    if (n.length - 1 >= GOAL) finish(true, Math.min(10, perfect * 3));
  };
  useKeys((k) => k === ' ' && drop());

  const H = 18, base = 300;
  const shift = Math.max(0, stack.length - 9) * H;
  return (
    <div className="mg mg--ice" onPointerDown={drop}>
      <div className="mg__stats"><span>🧱 {stack.length - 1}/{GOAL}</span><span className="small">Tap (or Space) to drop the ice block. Line it up — overhangs break off.</span><span>perfect {perfect}</span></div>
      <svg viewBox="0 0 600 320" className="mg-svg">
        <rect width="600" height="320" fill="#dff3ff" />
        <rect y={300} width={600} height={20} fill="#5fa8d9" />
        <g transform={`translate(0 ${shift})`}>
          {stack.map((s, i) => (
            <g key={i}>
              <rect x={s.x} y={base - (i + 1) * H} width={s.w} height={H} fill={i % 2 ? '#e9f6fd' : '#cfe8f6'} />
              <rect x={s.x} y={base - (i + 1) * H} width={s.w} height={4} fill="#ffffff" opacity={0.8} />
            </g>
          ))}
          <rect x={cx} y={base - (stack.length + 1) * H - 12} width={top.w} height={H} fill="#bfe2f5" stroke="#8fc6e2" />
        </g>
        {falling && <rect x={falling.x} y={falling.y + 160} width={falling.w} height={H} fill="#bfe2f5" opacity={0.7} transform={`rotate(${falling.y / 6} ${falling.x} ${falling.y + 160})`} />}
      </svg>
    </div>
  );
}

