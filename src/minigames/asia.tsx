import { useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { Pad, pickOne, rand, svgPoint, useKeys, useLoop, useOnce } from './kit';
import { Timer, useCountdown } from './useCountdown';
import type { IbaId } from '../game/types';

const JUNK = ['#e07a5f', '#7fd3ff', '#f2c14e', '#9aa3ad', '#c084fc', '#eef0f2'];

// ---------------------------------------------------------------- Landfill Escape (goal)

type Drop = { id: number; lane: number; y: number; vy: number; c: string };

export function LandfillEscape({ onFinish, me }: GameProps) {
  const LANES = 5, laneX = (i: number) => 70 + i * 115;
  const [lane, setLane] = useState(2);
  const [drops, setDrops] = useState<Drop[]>([]);
  const [progress, setProgress] = useState(0);
  const [stun, setStun] = useState(0);
  const [hits, setHits] = useState(0);
  const spawn = useRef(0), id = useRef(0), laneRef = useRef(2), dropsRef = useRef<Drop[]>([]), stunRef = useRef(0);
  laneRef.current = lane;
  const { finish, done } = useOnce(onFinish);

  const move = (d: number) => setLane((l) => Math.max(0, Math.min(LANES - 1, l + d)));
  useKeys((k) => (k === 'ArrowLeft' ? move(-1) : k === 'ArrowRight' ? move(1) : null));

  useLoop((dt) => {
    if (done.current) return;
    stunRef.current = Math.max(0, stunRef.current - dt);
    setStun(stunRef.current);
    if (stunRef.current <= 0) setProgress((p) => {
      const n = p + dt * 4.2;
      if (n >= 100) finish(true, Math.max(0, 10 - hits * 3));
      return Math.min(100, n);
    });
    spawn.current -= dt;
    let next = dropsRef.current.map((d) => ({ ...d, y: d.y + d.vy * dt }));
    const landed = next.filter((d) => d.y >= 250 && d.y - d.vy * dt < 250);
    if (landed.some((d) => d.lane === laneRef.current) && stunRef.current <= 0) {
      stunRef.current = 1.2; setStun(1.2); setHits((h) => h + 1); setProgress((p) => Math.max(0, p - 10));
    }
    next = next.filter((d) => d.y < 330);
    if (spawn.current <= 0) {
      spawn.current = rand(0.35, 0.7);
      next.push({ id: id.current++, lane: Math.floor(Math.random() * LANES), y: -30, vy: rand(160, 230), c: pickOne(JUNK) });
    }
    dropsRef.current = next;
    setDrops(next);
  });

  return (
    <div className="mg mg--city">
      <div className="mg__stats"><span>🗑️ climb {Math.round(progress)}%</span><span className="small">Dodge falling rubbish (← →). A shadow shows where it lands.</span><span>hits {hits}</span></div>
      <svg viewBox="0 0 600 320" className="mg-svg" onPointerDown={(e) => { const p = svgPoint(e, 600, 320); move(p.x < laneX(lane) ? -1 : 1); }}>
        <polygon points="0,320 0,200 120,150 260,120 420,140 600,190 600,320" fill="#8a7a62" />
        {Array.from({ length: 30 }, (_, i) => <rect key={i} x={(i * 41) % 600} y={180 + ((i * 23) % 120)} width={10} height={7} fill={JUNK[i % JUNK.length]} opacity={0.7} />)}
        <rect x={0} y={292} width={(progress / 100) * 600} height={8} fill="#7bd389" />
        {drops.map((d) => (
          <g key={d.id}>
            <ellipse cx={laneX(d.lane)} cy={262} rx={26 * Math.min(1, (d.y + 30) / 280)} ry={6} fill="#000" opacity={0.25} />
            <rect x={laneX(d.lane) - 16} y={d.y - 12} width={32} height={24} rx={4} fill={d.c} transform={`rotate(${d.y % 360} ${laneX(d.lane)} ${d.y})`} />
          </g>
        ))}
        <image href={`/ibas/${me}.png`} x={laneX(lane) - 34} y={196} width={68} height={68} opacity={stun > 0 ? 0.5 : 1} className={stun > 0 ? 'mg-wobble' : ''} />
      </svg>
      <Pad onDir={(k) => move(k === 'ArrowLeft' ? -1 : 1)} keys={['ArrowLeft', 'ArrowRight']} />
    </div>
  );
}

// ---------------------------------------------------------------- Garbage Monster (timed)

type Obs = { id: number; x: number; w: number; h: number; c: string };
const RUN_TIME = 30;

export function GarbageMonster({ onFinish, me }: GameProps) {
  const [y, setY] = useState(0);
  const vy = useRef(0);
  const [obs, setObs] = useState<Obs[]>([]);
  const [lives, setLives] = useState(3);
  const [inv, setInv] = useState(0);
  const speed = useRef(260), spawn = useRef(1), id = useRef(0), yRef = useRef(0), obsRef = useRef<Obs[]>([]), invRef = useRef(0), livesRef = useRef(3);
  const { finish, done } = useOnce(onFinish);
  const left = useCountdown(RUN_TIME, () => finish(true, lives === 3 ? 10 : 0));

  const jump = () => { if (yRef.current <= 0.5 && !done.current) vy.current = 520; };
  useKeys((k) => (k === ' ' || k === 'ArrowUp') && jump());

  useLoop((dt) => {
    if (done.current) return;
    vy.current -= 1300 * dt;
    yRef.current = Math.max(0, yRef.current + vy.current * dt);
    if (yRef.current === 0) vy.current = 0;
    setY(yRef.current);
    invRef.current = Math.max(0, invRef.current - dt);
    setInv(invRef.current);
    speed.current += dt * 6;
    spawn.current -= dt;
    let next = obsRef.current.map((o) => ({ ...o, x: o.x - speed.current * dt })).filter((o) => o.x > -60);
    if (spawn.current <= 0) {
      spawn.current = rand(0.9, 1.6);
      next.push({ id: id.current++, x: 640, w: rand(26, 46), h: rand(26, 50), c: pickOne(JUNK) });
    }
    const hit = next.find((o) => o.x < 172 && o.x + o.w > 128 && yRef.current < o.h - 4);
    if (hit && invRef.current <= 0) {
      invRef.current = 1.2;
      next = next.filter((o) => o !== hit);
      livesRef.current -= 1;
      setLives(livesRef.current);
      if (livesRef.current <= 0) finish(false);
    }
    obsRef.current = next;
    setObs(next);
  });

  const monsterX = -60 + (3 - lives) * 38;
  return (
    <div className="mg mg--city" onPointerDown={jump}>
      <Timer left={left} total={RUN_TIME} />
      <div className="mg__stats"><span>{'💚'.repeat(Math.max(0, lives))}</span><span className="small">Run! Jump the rubble (Space or tap). Each hit lets the monster closer.</span></div>
      <svg viewBox="0 0 600 300" className="mg-svg">
        {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={((i * 130 - (done.current ? 0 : performance.now() / 20)) % 780 + 780) % 780 - 90} y={60 + (i % 3) * 20} width={70} height={200} fill="#6d6873" opacity={0.6} />)}
        <rect x={0} y={260} width={600} height={40} fill="#5a5560" />
        <g transform={`translate(${monsterX} 120)`} className="mg-monster">
          <polygon points="0,140 20,30 70,0 130,20 150,140" fill="#6f6250" />
          {Array.from({ length: 10 }, (_, i) => <rect key={i} x={20 + ((i * 29) % 110)} y={30 + ((i * 17) % 100)} width={14} height={10} fill={JUNK[i % JUNK.length]} />)}
          <circle cx={110} cy={50} r={8} fill="#ff5a3c" /><circle cx={84} cy={46} r={6} fill="#ff5a3c" />
        </g>
        {obs.map((o) => <rect key={o.id} x={o.x} y={260 - o.h} width={o.w} height={o.h} rx={4} fill={o.c} />)}
        <image href={`/ibas/${me as IbaId}.png`} x={116} y={190 - y} width={70} height={70} opacity={inv > 0 ? 0.55 : 1} />
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- Catch the Rubbish (relaxed, co-op)

type Fall = { id: number; x: number; y: number; vy: number; c: string };

export function CatchRubbish({ onFinish, partners, me }: GameProps) {
  const GOAL = 18 + partners.length * 8;
  const [binX, setBinX] = useState(300);
  const [helpers, setHelpers] = useState<Record<string, number>>(() => Object.fromEntries(partners.map((p, i) => [p, 150 + i * 300])));
  const [items, setItems] = useState<Fall[]>([]);
  const [caught, setCaught] = useState<Record<string, number>>({});
  const spawn = useRef(0), id = useRef(0), binRef = useRef(300), itemsRef = useRef<Fall[]>([]), caughtRef = useRef<Record<string, number>>({});
  const helpersRef = useRef(helpers);
  binRef.current = binX;
  const { finish, done } = useOnce(onFinish);
  const total = Object.values(caught).reduce((a, b) => a + b, 0);
  const held = useKeys();

  useLoop((dt) => {
    if (done.current) return;
    if (held.current.has('ArrowLeft')) setBinX((x) => Math.max(40, x - 420 * dt));
    if (held.current.has('ArrowRight')) setBinX((x) => Math.min(560, x + 420 * dt));
    spawn.current -= dt;
    const next = itemsRef.current.map((it) => ({ ...it, y: it.y + it.vy * dt }));
    const keep: Fall[] = [];
    const credit: Record<string, number> = {};
    for (const it of next) {
      if (it.y >= 262 && it.y < 290) {
        const who = Math.abs(it.x - binRef.current) < 46 ? 'me' : Object.entries(helpersRef.current).find(([, hx]) => Math.abs(it.x - hx) < 40)?.[0];
        if (who) { credit[who] = (credit[who] ?? 0) + 1; continue; }
      }
      if (it.y < 330) keep.push(it);
    }
    if (Object.keys(credit).length) {
      const n = { ...caughtRef.current };
      for (const [k, v] of Object.entries(credit)) n[k] = (n[k] ?? 0) + v;
      caughtRef.current = n;
      setCaught(n);
      const sum = Object.values(n).reduce((a, b) => a + b, 0);
      if (sum >= GOAL) finish(true, 0, partners.length ? (n.me ?? 0) / sum : undefined);
    }
    if (spawn.current <= 0) {
      spawn.current = rand(0.4, 0.8) / (1 + partners.length * 0.5);
      keep.push({ id: id.current++, x: rand(40, 560), y: -20, vy: rand(110, 170), c: pickOne(JUNK) });
    }
    itemsRef.current = keep;
    setItems(keep);
    // Simulated partners drift toward the nearest falling item the player isn't already under.
    const h = { ...helpersRef.current };
    for (const p of Object.keys(h)) {
      const target = keep.filter((it) => it.y > 80).sort((a, b) => b.y - a.y).find((it) => Math.abs(it.x - binRef.current) > 60);
      if (target) h[p] += Math.sign(target.x - h[p]) * Math.min(Math.abs(target.x - h[p]), 260 * dt);
    }
    helpersRef.current = h;
    setHelpers(h);
  });

  return (
    <div className="mg mg--city">
      <div className="mg__stats"><span>🧺 {total}/{GOAL}</span><span className="small">Move the bin with your pointer or ← →. Misses are fine — the river will bring more.</span><span>you {caught.me ?? 0}</span></div>
      <svg viewBox="0 0 600 320" className="mg-svg" onPointerMove={(e) => setBinX(Math.max(40, Math.min(560, svgPoint(e, 600, 320).x)))}>
        <path d="M0 290 Q150 270 300 290 T600 288 V320 H0 Z" fill="#5f8a8a" />
        {items.map((it) => <rect key={it.id} x={it.x - 9} y={it.y - 7} width={18} height={14} rx={3} fill={it.c} transform={`rotate(${it.y * 2} ${it.x} ${it.y})`} />)}
        {Object.entries(helpers).map(([p, x]) => (
          <g key={p}>
            <path d={`M${x - 34} 262 L${x + 34} 262 L${x + 26} 300 L${x - 26} 300 Z`} fill="#4f8f5a" />
            <image href={`/ibas/${p}.png`} x={x - 20} y={222} width={40} height={40} />
          </g>
        ))}
        <path d={`M${binX - 44} 262 L${binX + 44} 262 L${binX + 34} 304 L${binX - 34} 304 Z`} fill="#2f7a3e" />
        <rect x={binX - 48} y={256} width={96} height={8} rx={3} fill="#3f9a4f" />
        <image href={`/ibas/${me}.png`} x={binX - 24} y={208} width={48} height={48} />
      </svg>
    </div>
  );
}
