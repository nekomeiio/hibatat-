import { useMemo, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { Iba } from '../components/Iba';
import { Pad, pickOne, rand, useKeys, useLoop, useOnce, usePartners, useShares } from './kit';

// ---------------------------------------------------------------- Turtle Rescue (goal)

/** # net, b plastic bag (looks like a jellyfish), S start, E open sea. Three mazes, verified solvable. */
const MAZES = [
  ['S..#.....', '##.#.###.', '...#.b.#.', '.###.#.#.', '....b#...', '###....#E'],
  ['S.#......', '.##.####.', '....b..#.', '#.####.#.', '#.b....#.', '#.#####.E'],
  ['S...#....', '##.##.##.', '.b..#..#.', '.##...b#.', '...#.###.', '#.....b.E'],
];

export function TurtleRescue({ onFinish }: GameProps) {
  const [level, setLevel] = useState(0);
  const [pos, setPos] = useState<[number, number]>([0, 0]);
  const [mistakes, setMistakes] = useState(0);
  const [note, setNote] = useState('Guide the turtle to the open sea →');
  const { finish } = useOnce(onFinish);
  const maze = MAZES[level];

  const move = (dr: number, dc: number) => {
    const [r, c] = pos;
    const nr = r + dr, nc = c + dc;
    const cell = maze[nr]?.[nc];
    if (!cell || cell === '#') return setNote('Nets block the way.');
    if (cell === 'b') {
      setMistakes((m) => m + 1);
      setNote('The turtle mistook a plastic bag for a jellyfish! Back to the start.');
      return setPos([0, 0]);
    }
    setPos([nr, nc]);
    if (cell === 'E') {
      if (level === MAZES.length - 1) return finish(true, Math.max(0, 10 - mistakes * 3));
      setNote(`Turtle ${level + 1} is free! Next one…`);
      setLevel(level + 1);
      setPos([0, 0]);
    }
  };
  const dir: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  useKeys((k) => dir[k] && move(...dir[k]));

  return (
    <div className="mg mg--sea">
      <div className="mg__stats"><span>🐢 {level}/{MAZES.length} rescued</span><span className="small">{note}</span><span>bags {mistakes}</span></div>
      <div className="grid-board" style={{ gridTemplateColumns: `repeat(${maze[0].length}, 1fr)` }}>
        {maze.flatMap((row, r) => row.split('').map((ch, c) => {
          const here = pos[0] === r && pos[1] === c;
          const adj = Math.abs(pos[0] - r) + Math.abs(pos[1] - c) === 1;
          return (
            <button key={`${r}-${c}`} className={`cell cell--sea ${ch === '#' ? 'cell--net' : ''} ${adj ? 'is-adj' : ''}`} onClick={() => adj && move(r - pos[0], c - pos[1])} aria-label={ch}>
              {here ? '🐢' : ch === 'b' ? <span className="jelly">🛍️</span> : ch === 'E' ? '🌊' : ch === '#' ? '🕸️' : ''}
            </button>
          );
        }))}
      </div>
      <Pad onDir={(k) => dir[k] && move(...dir[k])} />
    </div>
  );
}

// ---------------------------------------------------------------- Water Gates (goal, co-op)

type Gate = { id: string; label: string; to: [string, string]; solution: 0 | 1 };
type GateLevel = { sources: { id: string; clean: boolean; first: string }[]; gates: Gate[] };

const GATE_LEVELS: GateLevel[] = [
  {
    sources: [{ id: 'Clean spring', clean: true, first: 'G1' }, { id: 'Farm runoff', clean: false, first: 'G2' }],
    gates: [
      { id: 'G1', label: 'Spring gate', to: ['RES', 'G3'], solution: 0 },
      { id: 'G2', label: 'Runoff gate', to: ['G3', 'SEA'], solution: 0 },
      { id: 'G3', label: 'Delta gate', to: ['RES', 'TREAT'], solution: 1 },
    ],
  },
  {
    sources: [{ id: 'Spring A', clean: true, first: 'GA' }, { id: 'Spring B', clean: true, first: 'GB' }, { id: 'City drain', clean: false, first: 'GD' }],
    gates: [
      { id: 'GA', label: 'Gate A', to: ['RES', 'G4'], solution: 0 },
      { id: 'GB', label: 'Gate B', to: ['G4', 'FIELDS'], solution: 0 },
      { id: 'GD', label: 'Drain gate', to: ['G4', 'G5'], solution: 1 },
      { id: 'G4', label: 'Junction', to: ['RES', 'G5'], solution: 0 },
      { id: 'G5', label: 'Outfall', to: ['TREAT', 'SEA'], solution: 0 },
    ],
  },
];
const DEST: Record<string, string> = { RES: '💧 Reservoir', TREAT: '🧪 Treatment pond', SEA: '🌊 Sea', FIELDS: '🌾 Fields' };

export function WaterGates({ onFinish, partners }: GameProps) {
  const [level, setLevel] = useState(0);
  const L = GATE_LEVELS[level];
  const [state, setState] = useState<Record<string, 0 | 1>>(() => Object.fromEntries(GATE_LEVELS[0].gates.map((g) => [g.id, (1 - g.solution) as 0 | 1])));
  const shares = useShares();
  const { finish, done } = useOnce(onFinish);

  const route = (start: string, st: Record<string, 0 | 1>) => {
    let at = start;
    for (let i = 0; i < 10 && L.gates.some((g) => g.id === at); i++) at = L.gates.find((g) => g.id === at)!.to[st[at]];
    return at;
  };
  const arrivals = (st: Record<string, 0 | 1>) => L.sources.map((s) => ({ ...s, at: route(s.first, st) }));
  const solved = (st: Record<string, 0 | 1>) => arrivals(st).every((a) => (a.clean ? a.at === 'RES' : a.at === 'TREAT'));

  const apply = (st: Record<string, 0 | 1>, who: string) => {
    setState(st);
    shares.add(who);
    if (solved(st)) {
      if (level === GATE_LEVELS.length - 1) finish(true, 5, partners.length ? ((shares.by.me ?? 0) + (who === 'me' ? 1 : 0)) / (shares.total + 1) : undefined);
      else setTimeout(() => {
        setLevel(level + 1);
        setState(Object.fromEntries(GATE_LEVELS[level + 1].gates.map((g) => [g.id, (1 - g.solution) as 0 | 1])));
      }, 700);
    }
  };
  const flip = (id: string) => !done.current && apply({ ...state, [id]: (1 - state[id]) as 0 | 1 }, 'me');
  // A partner checks one wrong gate at a time and sets it right.
  usePartners(partners, 6000, (who) => {
    const wrong = L.gates.find((g) => state[g.id] !== g.solution);
    if (wrong && !done.current) apply({ ...state, [wrong.id]: wrong.solution }, who);
  });

  const arr = arrivals(state);
  return (
    <div className="mg mg--sea">
      <div className="mg__stats"><span>🚰 Level {level + 1}/{GATE_LEVELS.length}</span><span className="small">Clean water to the reservoir, dirty water to treatment.</span></div>
      <div className="gates">
        <div className="gates__row">{L.sources.map((s) => <span key={s.id} className={`src ${s.clean ? 'is-clean' : 'is-dirty'}`}>{s.clean ? '💧' : '🟤'} {s.id}</span>)}</div>
        <div className="gates__row">
          {L.gates.map((g) => (
            <button key={g.id} className="gate" onClick={() => flip(g.id)}>
              <b>{g.label}</b>
              <span className={`gate__arrow ${state[g.id] ? 'is-right' : ''}`}>⬇</span>
              <small>to {DEST[g.to[state[g.id]]] ?? L.gates.find((x) => x.id === g.to[state[g.id]])!.label}</small>
            </button>
          ))}
        </div>
        <div className="gates__row">
          {['RES', 'TREAT', 'SEA', 'FIELDS'].filter((d) => d !== 'FIELDS' || level > 0).map((d) => (
            <span key={d} className="dest">
              <b>{DEST[d]}</b>
              <span>{arr.filter((a) => a.at === d).map((a) => <i key={a.id} className={a.clean ? 'is-clean' : 'is-dirty'} title={a.id} />)}</span>
            </span>
          ))}
        </div>
      </div>
      {partners.length > 0 && <p className="small muted">Your partners are checking the gates too.</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Whale Cleaning (relaxed, co-op)

export function WhaleCleaning({ onFinish, partners }: GameProps) {
  const total = 14 + partners.length * 6;
  const items = useMemo(() => Array.from({ length: total }, (_, i) => ({
    id: i, x: 120 + ((i * 53) % 360), y: 150 + ((i * 37) % 80), kind: i % 3 === 0 ? 'slime' : pickOne(['bag', 'bottle', 'net']),
  })), [total]);
  const [hp, setHp] = useState<Record<number, number>>(() => Object.fromEntries(items.map((it) => [it.id, it.kind === 'slime' ? 4 : 3])));
  const [scrubbing, setScrubbing] = useState(false);
  const shares = useShares();
  const { finish } = useOnce(onFinish);
  const left = Object.values(hp).filter((h) => h > 0).length;

  const hit = (id: number, who: string, dmg = 1) => {
    setHp((h) => {
      if (h[id] <= 0) return h;
      const next = { ...h, [id]: h[id] - dmg };
      if (next[id] <= 0) {
        shares.add(who);
        if (Object.values(next).every((v) => v <= 0)) setTimeout(() => finish(true, 0, partners.length ? ((shares.by.me ?? 0) + (who === 'me' ? 1 : 0)) / total : undefined), 400);
      }
      return next;
    });
  };
  usePartners(partners, 2600, (who) => {
    const target = items.find((it) => hp[it.id] > 0);
    if (target) hit(target.id, who, 99);
  });

  return (
    <div className="mg mg--sea" onPointerUp={() => setScrubbing(false)} onPointerLeave={() => setScrubbing(false)}>
      <div className="mg__stats"><span>🐋 {total - left}/{total} cleared</span><span className="small">Press and scrub over the plastic and slime.</span></div>
      <svg viewBox="0 0 600 320" className="mg-svg">
        <path d="M40 120 Q300 20 560 120 L560 250 Q300 330 40 250 Z" fill="#3d5a7a" />
        <path d="M80 140 Q300 70 520 140 L520 236 Q300 296 80 236 Z" fill="#c98b9a" />
        {Array.from({ length: 22 }, (_, i) => <rect key={i} x={92 + i * 19} y={140 - Math.sin((i / 21) * Math.PI) * 50} width={9} height={36} rx={3} fill="#efe6cf" />)}
        <path d="M120 236 Q300 280 480 236" stroke="#8a4a5a" strokeWidth={10} fill="none" />
        {items.map((it) => hp[it.id] > 0 && (
          <g key={it.id} onPointerDown={() => { setScrubbing(true); hit(it.id, 'me'); }} onPointerEnter={() => scrubbing && hit(it.id, 'me')} style={{ cursor: 'pointer' }} opacity={0.4 + hp[it.id] * 0.15}>
            {it.kind === 'slime' && <ellipse cx={it.x} cy={it.y} rx={22} ry={13} fill="#7a9a3a" />}
            {it.kind === 'bag' && <path d={`M${it.x - 16} ${it.y} q16 -26 32 0 q-16 14 -32 0`} fill="#eef0f2" />}
            {it.kind === 'bottle' && <rect x={it.x - 18} y={it.y - 7} width={36} height={14} rx={6} fill="#9be3ff" />}
            {it.kind === 'net' && <path d={`M${it.x - 18} ${it.y - 10} l36 20 m-36 0 l36 -20 m-18 -8 l0 28`} stroke="#5a7a3a" strokeWidth={4} />}
          </g>
        ))}
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- Water-Saving Prompts (goal)

/** Water each seedling into its green band with as few pours ("prompts") as possible. */
export function WaterSaving({ onFinish }: GameProps) {
  const targets = useMemo(() => Array.from({ length: 5 }, () => Math.round(rand(30, 80))), []);
  const [levels, setLevels] = useState([0, 0, 0, 0, 0]);
  const [sel, setSel] = useState(0);
  const [pours, setPours] = useState(0);
  const [waste, setWaste] = useState(0);
  const pouring = useRef(false);
  const { finish, done } = useOnce(onFinish);
  const BAND = 8;
  const ok = (i: number, lv = levels) => Math.abs(lv[i] - targets[i]) <= BAND;

  useLoop((dt) => {
    if (!pouring.current || done.current) return;
    setLevels((lv) => {
      const next = [...lv];
      next[sel] = lv[sel] + dt * 38;
      if (next[sel] > 100) { setWaste((w) => w + (next[sel] - 100)); next[sel] = 100; }
      return next;
    });
  });
  const start = () => { if (!done.current) { pouring.current = true; setPours((p) => p + 1); } };
  const stop = () => {
    if (!pouring.current) return;
    pouring.current = false;
    setTimeout(() => setLevels((lv) => {
      if (lv.every((_, i) => ok(i, lv))) finish(true, pours <= 6 && waste < 5 ? 10 : pours <= 9 ? 5 : 0);
      return lv;
    }), 50);
  };
  const drain = () => setLevels((lv) => { const n = [...lv]; setWaste((w) => w + n[sel]); n[sel] = 0; return n; });

  return (
    <div className="mg mg--sea">
      <div className="mg__stats"><span>💧 pours {pours}</span><span className="small">Hold to pour into the selected seedling. Stop inside the green band.</span><span>wasted {Math.round(waste)}</span></div>
      <div className="seedlings">
        {levels.map((lv, i) => (
          <button key={i} className={`seedling ${sel === i ? 'is-sel' : ''} ${ok(i) ? 'is-ok' : ''}`} onClick={() => setSel(i)}>
            <span className="seedling__pot">
              <span className="seedling__band" style={{ bottom: `${targets[i] - BAND}%`, height: `${BAND * 2}%` }} />
              <span className="seedling__water" style={{ height: `${lv}%` }} />
            </span>
            <span className="seedling__sprout">{ok(i) ? '🌱' : lv > targets[i] + BAND ? '🥀' : '🌰'}</span>
          </button>
        ))}
      </div>
      <div className="row">
        <button className="btn btn--teal btn--lg" onPointerDown={start} onPointerUp={stop} onPointerLeave={stop}>Hold to pour</button>
        <button className="btn btn--ghost btn--sm" onClick={drain}>Empty pot (wastes it)</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Fish Food (relaxed)

type Bit = { id: number; x: number; y: number; vy: number; food: boolean };

export function FishFood({ onFinish, me }: GameProps) {
  const [bits, setBits] = useState<Bit[]>([]);
  const [fed, setFed] = useState(0);
  const [scooped, setScooped] = useState(0);
  const [swallowed, setSwallowed] = useState(0);
  const spawn = useRef(0), nextId = useRef(0);
  const { finish, done } = useOnce(onFinish);
  const GOAL = 10;

  const bitsRef = useRef<Bit[]>([]);
  useLoop((dt) => {
    if (done.current) return;
    spawn.current -= dt;
    let next = bitsRef.current.map((b) => ({ ...b, y: b.y + b.vy * dt, x: b.x + Math.sin(b.y / 20) * 0.4 }));
    const sunkPlastic = next.filter((b) => b.y > 300 && !b.food).length;
    if (sunkPlastic) setSwallowed((s) => s + sunkPlastic);
    next = next.filter((b) => b.y <= 300);
    if (spawn.current <= 0) {
      spawn.current = rand(0.5, 0.9);
      next.push({ id: nextId.current++, x: rand(40, 560), y: -10, vy: rand(40, 70), food: Math.random() < 0.55 });
    }
    bitsRef.current = next;
    setBits(next);
  });
  const tap = (b: Bit) => {
    if (!bitsRef.current.some((x) => x.id === b.id)) return;
    bitsRef.current = bitsRef.current.filter((x) => x.id !== b.id);
    setBits(bitsRef.current);
    if (b.food) {
      const n = fed + 1;
      setFed(n);
      if (n >= GOAL) finish(true, Math.max(0, 10 - swallowed * 2));
    } else setScooped((s) => s + 1);
  };

  return (
    <div className="mg mg--sea">
      <div className="mg__stats"><span>🦐 fed {fed}/{GOAL}</span><span className="small">Tap natural food to feed the fish; tap plastic to scoop it away.</span><span>🧴 scooped {scooped} · swallowed {swallowed}</span></div>
      <svg viewBox="0 0 600 320" className="mg-svg">
        <rect width="600" height="320" fill="#2f8fd0" opacity={0.25} />
        {[110, 300, 470].map((x, i) => <g key={i} className="lp-bob"><path d={`M${x - 26} 296 q26 -22 52 0 q-26 22 -52 0 Z`} fill={['#ffb347', '#ff8fa3', '#7fd3ff'][i]} /><path d={`M${x + 26} 296 l12 -10 l0 20 Z`} fill={['#e09a37', '#e07a8a', '#5fb3df'][i]} /><circle cx={x - 12} cy={292} r={3} fill="#1d2433" /></g>)}
        {bits.map((b) => (
          <g key={b.id} onPointerDown={() => tap(b)} style={{ cursor: 'pointer' }}>
            <circle cx={b.x} cy={b.y} r={14} fill="transparent" />
            {b.food
              ? <path d={`M${b.x - 8} ${b.y} q8 -8 16 0 q-8 6 -16 0 M${b.x + 8} ${b.y} l4 -3`} fill="#ff8fa3" stroke="#c0566a" strokeWidth={1} />
              : <><ellipse cx={b.x} cy={b.y} rx={8} ry={5} fill="#ffb3c1" /><path d={`M${b.x - 4} ${b.y - 2} l5 0`} stroke="#ffffff" strokeWidth={1.5} /></>}
          </g>
        ))}
      </svg>
      <div className="mg__me"><Iba id={me} size={56} mood="happy" /></div>
    </div>
  );
}
