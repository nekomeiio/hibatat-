import { useMemo, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { pickOne, rand, svgPoint, useKeys, useLoop, useOnce, usePartners } from './kit';

// ---------------------------------------------------------------- Build a Nest (goal)

const GOOD = [{ label: 'twig', c: '#8a5a33' }, { label: 'moss', c: '#6f9a2e' }, { label: 'feather', c: '#f4efe2' }, { label: 'dry grass', c: '#d9b45a' }];
const BAD = [{ label: 'plastic straw', c: '#ff5a8a' }, { label: 'wire', c: '#9aa3ad' }, { label: 'bottle cap', c: '#3f86d9' }, { label: 'fishing line', c: '#b6f0ff' }];
type Mat = { id: number; x: number; y: number; vy: number; good: boolean; kind: { label: string; c: string }; r: number };

export function BuildNest({ onFinish, me }: GameProps) {
  const GOAL = 12;
  const [nestX, setNestX] = useState(300);
  const [mats, setMats] = useState<Mat[]>([]);
  const [good, setGood] = useState(0);
  const [bad, setBad] = useState(0);
  const [flash, setFlash] = useState<string | null>(null);
  const spawn = useRef(0), id = useRef(0), nestRef = useRef(300), matsRef = useRef<Mat[]>([]), goodRef = useRef(0), badRef = useRef(0);
  nestRef.current = nestX;
  const held = useKeys();
  const { finish, done } = useOnce(onFinish);

  useLoop((dt) => {
    if (done.current) return;
    if (held.current.has('ArrowLeft')) setNestX((x) => Math.max(50, x - 400 * dt));
    if (held.current.has('ArrowRight')) setNestX((x) => Math.min(550, x + 400 * dt));
    spawn.current -= dt;
    const keep: Mat[] = [];
    for (const m of matsRef.current.map((m) => ({ ...m, y: m.y + m.vy * dt, r: m.r + dt * 90 }))) {
      if (m.y > 250 && m.y < 275 && Math.abs(m.x - nestRef.current) < 50) {
        if (m.good) {
          goodRef.current += 1;
          setGood(goodRef.current);
          if (goodRef.current >= GOAL) finish(true, Math.max(0, 10 - badRef.current * 3));
        } else {
          badRef.current += 1;
          goodRef.current = Math.max(0, goodRef.current - 1);
          setBad(badRef.current); setGood(goodRef.current);
          setFlash(`Not the ${m.kind.label}! The chick could get tangled.`);
        }
        continue;
      }
      if (m.y < 330) keep.push(m);
    }
    if (spawn.current <= 0) {
      spawn.current = rand(0.55, 0.95);
      const isGood = Math.random() < 0.58;
      keep.push({ id: id.current++, x: rand(40, 560), y: -20, vy: rand(90, 140), good: isGood, kind: pickOne(isGood ? GOOD : BAD), r: rand(0, 180) });
    }
    matsRef.current = keep;
    setMats(keep);
  });

  return (
    <div className="mg mg--forest">
      <div className="mg__stats"><span>🪺 {good}/{GOAL}</span><span className="small">{flash ?? 'Catch natural materials; dodge the junk people left behind.'}</span><span>junk {bad}</span></div>
      <svg viewBox="0 0 600 320" className="mg-svg" onPointerMove={(e) => setNestX(Math.max(50, Math.min(550, svgPoint(e, 600, 320).x)))}>
        <path d="M0 40 Q300 0 600 50" stroke="#6b4428" strokeWidth={18} fill="none" />
        {[60, 200, 360, 520].map((x) => <polygon key={x} points={`${x - 26},40 ${x},${10} ${x + 26},44`} fill="#4fae4f" />)}
        {mats.map((m) => (
          <g key={m.id} transform={`rotate(${m.r} ${m.x} ${m.y})`}>
            {m.kind.label === 'feather' ? <path d={`M${m.x - 12} ${m.y} q12 -10 24 0 q-12 6 -24 0`} fill={m.kind.c} />
              : m.kind.label === 'bottle cap' ? <circle cx={m.x} cy={m.y} r={7} fill={m.kind.c} />
                : <rect x={m.x - 16} y={m.y - 3} width={32} height={6} rx={3} fill={m.kind.c} />}
          </g>
        ))}
        <ellipse cx={nestX} cy={272} rx={52} ry={16} fill="#8a5a33" />
        <ellipse cx={nestX} cy={266} rx={40} ry={9} fill="#5a3a22" />
        {Array.from({ length: Math.min(good, GOAL) }, (_, i) => <path key={i} d={`M${nestX - 38 + i * 6} 264 l8 -3`} stroke="#c9955a" strokeWidth={2} />)}
        <image href={`/ibas/${me}.png`} x={nestX - 22} y={210} width={44} height={44} />
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- Hidden Wildlife (relaxed, co-op)

const CRITTERS = ['🦘', '🦜', '🐸', '🦋', '🦇', '🐍', '🦎', '🐦'];
type Cover = { id: number; x: number; y: number; kind: 'bush' | 'rock' | 'log'; animal: string | null };

export function HiddenWildlife({ onFinish, partners }: GameProps) {
  const count = 6 + partners.length * 2;
  const covers = useMemo<Cover[]>(() => {
    const spots = Array.from({ length: 16 }, (_, i) => ({ id: i, x: 70 + (i % 6) * 92 + (Math.floor(i / 6) % 2) * 40, y: 110 + Math.floor(i / 6) * 80, kind: pickOne(['bush', 'rock', 'log'] as const), animal: null as string | null }));
    const shuffled = [...spots].sort(() => Math.random() - 0.5);
    shuffled.slice(0, count).forEach((s, i) => (s.animal = CRITTERS[i % CRITTERS.length]));
    return spots;
  }, [count]);
  const [found, setFound] = useState<Record<number, string>>({});
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [rustle, setRustle] = useState<number | null>(null);
  const { finish, done } = useOnce(onFinish);

  const reveal = (c: Cover, who: string) => {
    if (done.current || found[c.id]) return;
    if (!c.animal) { setChecked((s) => new Set(s).add(c.id)); return; }
    setFound((f) => {
      const n = { ...f, [c.id]: who };
      const total = Object.keys(n).length;
      if (total >= count) setTimeout(() => finish(true, 0, partners.length ? Object.values(n).filter((w) => w === 'me').length / total : undefined), 500);
      return n;
    });
  };
  // A hidden animal gives itself away now and then.
  useLoop(() => {
    if (Math.random() < 0.012) {
      const hidden = covers.filter((c) => c.animal && !found[c.id]);
      if (hidden.length) { const h = pickOne(hidden); setRustle(h.id); setTimeout(() => setRustle(null), 700); }
    }
  });
  usePartners(partners, 5200, (who) => {
    const hidden = covers.filter((c) => c.animal && !found[c.id]);
    if (hidden.length) reveal(pickOne(hidden), who);
  });

  return (
    <div className="mg mg--forest">
      <div className="mg__stats"><span>🔍 {Object.keys(found).length}/{count} found</span><span className="small">Watch for rustling, then look behind bushes, rocks and logs.</span></div>
      <svg viewBox="0 0 600 320" className="mg-svg">
        <rect width="600" height="320" fill="#2f6f3a" opacity={0.25} />
        {covers.map((c) => (
          <g key={c.id} onPointerDown={() => reveal(c, 'me')} style={{ cursor: 'pointer' }} className={rustle === c.id ? 'mg-rustle' : ''}>
            {found[c.id] && <text x={c.x} y={c.y - 22} fontSize={30} textAnchor="middle">{c.animal}</text>}
            {found[c.id] && found[c.id] !== 'me' && <image href={`/ibas/${found[c.id]}.png`} x={c.x + 14} y={c.y - 54} width={26} height={26} />}
            <g opacity={found[c.id] ? 0.45 : 1}>
              {c.kind === 'bush' && <><circle cx={c.x - 16} cy={c.y} r={20} fill="#4f9a3a" /><circle cx={c.x + 14} cy={c.y - 4} r={22} fill="#5fae44" /><circle cx={c.x} cy={c.y - 18} r={18} fill="#6fbf4a" /></>}
              {c.kind === 'rock' && <polygon points={`${c.x - 30},${c.y + 14} ${c.x - 20},${c.y - 16} ${c.x + 8},${c.y - 24} ${c.x + 30},${c.y + 14}`} fill="#8f8a84" />}
              {c.kind === 'log' && <><rect x={c.x - 34} y={c.y - 10} width={68} height={22} rx={11} fill="#8a5a33" /><ellipse cx={c.x + 34} cy={c.y + 1} rx={6} ry={11} fill="#d9b07a" /></>}
            </g>
            {checked.has(c.id) && !c.animal && <text x={c.x} y={c.y + 30} fontSize={11} textAnchor="middle" fill="#fff8e8">just leaves</text>}
          </g>
        ))}
      </svg>
    </div>
  );
}
