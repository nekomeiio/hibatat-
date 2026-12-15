import { useRef, useState, type PointerEvent as RPE } from 'react';
import type { GameProps } from './Shell';
import { BackdropFade, Pad, pickOne, rand, svgPoint, useKeys, useLoop, useOnce } from './kit';
import { Timer, useCountdown } from './useCountdown';
import type { IbaId } from '../game/types';
import { ASIA_ART, JUNK_ART, MONSTER_ART, SORT_ART, STONE_ART, artSrc } from './asiaArt';

const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
/** Everything that can fall or block the way: landfill junk plus the sortable rubbish. */
const DEBRIS = [...JUNK_ART, ...SORT_ART.map((s) => ({ src: s.src, r: s.r }))];

// ---------------------------------------------------------------- Landfill Escape (goal)

const LF = { W: 1000, H: 560, GROUND: 500, G: 720, TIME: 40, MAX_HITS: 3, SPEED: 380 };
/** Most rubbish in the air at once. */
const MAX_AIRBORNE = 3;

type Fall = { id: number; src: string; x: number; y: number; vx: number; vy: number; rot: number; spin: number; w: number; h: number; landed: number | null };
type Puff = { id: number; x: number; t: number };

export function LandfillEscape({ onFinish, me }: GameProps) {
  const [, setFrame] = useState(0);
  const px = useRef(LF.W / 2), pv = useRef(0);
  const falls = useRef<Fall[]>([]);
  const puffs = useRef<Puff[]>([]);
  const hits = useRef(0), inv = useRef(0), elapsed = useRef(0), spawnIn = useRef(1), nextId = useRef(0);
  const target = useRef<number | null>(null);
  const push = useRef(0);
  const held = useKeys();
  const { finish, done } = useOnce(onFinish);
  const left = useCountdown(LF.TIME, () => finish(true, Math.max(0, 10 - hits.current * 3)));

  useLoop((dt) => {
    if (done.current) return;
    elapsed.current += dt;
    const t = elapsed.current / LF.TIME;
    // Run: input sets a target speed; you get up to speed fast but not instantly.
    const dir = (held.current.has('ArrowLeft') ? -1 : 0) + (held.current.has('ArrowRight') ? 1 : 0) + push.current
      + (target.current !== null ? Math.sign(target.current - px.current) * (Math.abs(target.current - px.current) > 12 ? 1 : 0) : 0);
    const want = Math.max(-1, Math.min(1, dir)) * LF.SPEED;
    pv.current += (want - pv.current) * Math.min(1, dt * 14);
    px.current = Math.max(60, Math.min(LF.W - 60, px.current + pv.current * dt));
    inv.current = Math.max(0, inv.current - dt);

    // Spawn: steadily more often, never stacked on top of something already falling.
    spawnIn.current -= dt;
    if (spawnIn.current <= 0 && falls.current.filter((f) => f.landed === null).length < MAX_AIRBORNE) {
      spawnIn.current = rand(0.95, 1.45) * (1 - t * 0.3);
      for (let k = 0; k < 8; k++) {
        const x = rand(50, LF.W - 50);
        if (falls.current.some((f) => f.landed === null && Math.abs(f.x - x) < 120)) continue;
        const art = pickOne(DEBRIS);
        const w = Math.min(rand(58, 88), 92 * art.r), h = Math.min(w / art.r, 92);
        falls.current.push({ id: nextId.current++, src: art.src, x, y: -h, vx: rand(-25, 25), vy: rand(20, 90), rot: rand(0, 360), spin: rand(-200, 200), w: Math.min(w, 120), h, landed: null });
        break;
      }
    }
    // Physics: gravity, spin, a bounce on landing, then it settles and fades.
    const next: Fall[] = [];
    for (const f of falls.current) {
      if (f.landed === null) {
        f.vy += LF.G * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.spin * dt;
        // It vanishes the moment it reaches the ground, leaving a little dust.
        if (f.y >= LF.GROUND - f.h / 2 + 6) { puffs.current.push({ id: f.id, x: f.x, t: 0 }); continue; }
        // Only rubbish still in the air can hurt you.
        const top = LF.GROUND - 92;
        if (f.landed === null && f.vy > 0 && f.y + f.h / 2 > top + 10 && Math.abs(f.x - px.current) < f.w / 2 + 26 && inv.current <= 0) {
          hits.current += 1; inv.current = 1.3;
          puffs.current.push({ id: f.id, x: f.x, t: 0 });
          if (hits.current > LF.MAX_HITS) { finish(false); return; }
          continue;
        }
      }
      next.push(f);
    }
    falls.current = next;
    puffs.current = puffs.current.map((p) => ({ ...p, t: p.t + dt })).filter((p) => p.t < 0.5);
    setFrame((n) => (n + 1) % 1e6);
  });

  const onPointer = (e: RPE<SVGSVGElement>) => { if (e.buttons) target.current = svgPoint(e, LF.W, LF.H).x; };
  const t = elapsed.current / LF.TIME;
  const run = Math.abs(pv.current) > 20;
  const bob = run ? Math.abs(Math.sin(elapsed.current * 14)) * 5 : 0;
  return (
    <div className="mg mg--asia">
      <BackdropFade src={`${ASIA_ART}/meadow.jpg`} amount={smooth((t - 0.15) / 0.85)} live />
      <Timer left={left} total={LF.TIME} />
      <div className="mg__stats">
        <span>🗑️ escape {Math.round(Math.min(1, t) * 100)}%</span>
        <span className="small">Run with ← → (or hold where you want to go). Shadows show where rubbish will land — keep moving.</span>
        <span className={hits.current >= LF.MAX_HITS ? 'is-warn' : ''}>hits {hits.current}/{LF.MAX_HITS}</span>
      </div>
      <svg viewBox={`0 0 ${LF.W} ${LF.H}`} className="mg-svg landfill" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); target.current = svgPoint(e, LF.W, LF.H).x; }} onPointerMove={onPointer} onPointerUp={() => (target.current = null)} onPointerCancel={() => (target.current = null)}>
        {/* Landing shadows grow as rubbish gets closer. */}
        {falls.current.filter((f) => f.landed === null).map((f) => {
          const k = Math.max(0, Math.min(1, (f.y + f.h) / (LF.GROUND + f.h)));
          return <ellipse key={`s${f.id}`} cx={f.x} cy={LF.GROUND + 6} rx={(f.w / 2) * (0.4 + k * 0.7)} ry={7 + k * 4} fill="#1a0f05" opacity={0.15 + k * 0.35} />;
        })}
        {puffs.current.map((p) => <circle key={`p${p.id}`} cx={p.x} cy={LF.GROUND} r={14 + p.t * 70} fill="#c8b08a" opacity={0.5 * (1 - p.t / 0.5)} />)}
        {falls.current.map((f) => (
          <g key={f.id} transform={`translate(${f.x} ${f.y}) rotate(${f.rot})`}>
            <image href={artSrc(f.src)} x={-f.w / 2} y={-f.h / 2} width={f.w} height={f.h} />
          </g>
        ))}
        <g transform={`translate(${px.current} ${LF.GROUND - bob})`} opacity={inv.current > 0 && Math.floor(inv.current * 10) % 2 ? 0.4 : 1}>
          <ellipse cx={0} cy={bob + 4} rx={30} ry={7} fill="#1a0f05" opacity={0.3} />
          <image href={`/ibas/${me}.png`} x={-48} y={-94} width={96} height={96} transform={pv.current < -20 ? 'scale(-1 1)' : undefined} />
        </g>
      </svg>
      <Pad onDir={(k) => { push.current = k === 'ArrowLeft' ? -1 : 1; setTimeout(() => (push.current = 0), 180); }} keys={['ArrowLeft', 'ArrowRight']} />
    </div>
  );
}

// ---------------------------------------------------------------- Garbage Monster (timed)

const GM = { W: 1000, H: 500, GROUND: 430, G: 2300, JUMP: 820, TIME: 30, PX: 430 };
/** The monster's two spots: chasing (well in view) and closer (right behind you, for 3 s after a hit). */
const MON_H = 240, MON_W = MON_H * MONSTER_ART.r;
const MON_CHASE = 300 - MON_W, MON_CLOSE = GM.PX - 46 - MON_W - 16;
const MON_CLOSE_FOR = 3;
const OBSTACLES = [...JUNK_ART, ...STONE_ART, ...STONE_ART];

type Obs = { id: number; src: string; x: number; w: number; h: number };
type Bit = { id: number; src: string; r: number; x: number; y: number; vx: number; vy: number; rot: number; spin: number; s: number };
type Pebble = { id: number; src: string; r: number; x: number; s: number };

export function GarbageMonster({ onFinish, me }: GameProps) {
  const [, setFrame] = useState(0);
  const y = useRef(0), vy = useRef(0);
  const obs = useRef<Obs[]>([]);
  const bits = useRef<Bit[]>([]);
  const pebbles = useRef<Pebble[]>(Array.from({ length: 9 }, (_, i) => ({ id: i, ...pickOne(STONE_ART), x: i * 120 + rand(0, 60), s: rand(14, 26) })));
  const lives = useRef(3), inv = useRef(0), elapsed = useRef(0);
  const monX = useRef(MON_CHASE), monV = useRef(0), closeFor = useRef(0);
  const speed = useRef(330), gap = useRef(0.6), nextId = useRef(100), bitIn = useRef(0.4);
  const { finish, done } = useOnce(onFinish);
  const left = useCountdown(GM.TIME, () => finish(true, lives.current === 3 ? 10 : 0));

  const jump = () => { if (y.current <= 0.5 && !done.current) vy.current = GM.JUMP; };
  useKeys((k) => (k === ' ' || k === 'ArrowUp') && jump());
  const monsterX = () => monX.current;

  useLoop((dt) => {
    if (done.current) return;
    elapsed.current += dt;
    // Jump arc under gravity.
    vy.current -= GM.G * dt;
    y.current = Math.max(0, y.current + vy.current * dt);
    if (y.current === 0) vy.current = Math.max(0, vy.current);
    inv.current = Math.max(0, inv.current - dt);
    // The monster eases toward its spot like something heavy: a spring with damping.
    closeFor.current = Math.max(0, closeFor.current - dt);
    const targetX = closeFor.current > 0 ? MON_CLOSE : MON_CHASE;
    monV.current += ((targetX - monX.current) * 18 - monV.current * 8) * dt;
    monX.current += monV.current * dt;
    speed.current += dt * 7;
    // Obstacles scroll in; the next one never arrives before you've landed from the last jump.
    gap.current -= dt;
    let next = obs.current.map((o) => ({ ...o, x: o.x - speed.current * dt })).filter((o) => o.x > -150);
    if (gap.current <= 0) {
      const art = pickOne(OBSTACLES);
      const h = rand(40, 74), w = Math.min(h * art.r, 120);
      next.push({ id: nextId.current++, src: art.src, x: GM.W + 80, w, h: w / art.r });
      gap.current = rand(0.95, 1.6) * (330 / speed.current) + 0.25;
    }
    // Hitbox a little smaller than the art so near-misses feel fair.
    const hit = next.find((o) => o.x - o.w / 2 + 10 < GM.PX + 28 && o.x + o.w / 2 - 10 > GM.PX - 28 && y.current < o.h - 12);
    if (hit && inv.current <= 0) {
      inv.current = 1.3; closeFor.current = MON_CLOSE_FOR;
      next = next.filter((o) => o !== hit);
      lives.current -= 1;
      if (lives.current <= 0) { finish(false); return; }
    }
    obs.current = next;
    pebbles.current = pebbles.current.map((p) => (p.x < -60 ? { ...p, ...pickOne(STONE_ART), x: GM.W + rand(20, 120), s: rand(14, 26) } : { ...p, x: p.x - speed.current * dt }));
    // The monster sheds rubbish as it lumbers along; it falls and tumbles like real debris.
    bitIn.current -= dt;
    if (bitIn.current <= 0) {
      bitIn.current = rand(0.35, 0.8);
      const art = pickOne(DEBRIS);
      bits.current.push({ id: nextId.current++, src: art.src, r: art.r, x: monsterX() + rand(140, 300), y: GM.GROUND - rand(150, 230), vx: rand(-60, 40), vy: rand(-80, 20), rot: rand(0, 360), spin: rand(-260, 260), s: rand(18, 30) });
    }
    bits.current = bits.current.map((b) => {
      const n = { ...b, vy: b.vy + GM.G * 0.45 * dt, x: b.x + (b.vx - speed.current * 0.6) * dt, rot: b.rot + b.spin * dt };
      n.y = b.y + n.vy * dt;
      if (n.y > GM.GROUND - n.s / 2) { n.y = GM.GROUND - n.s / 2; n.vy = -n.vy * 0.3; n.spin *= 0.5; }
      return n;
    }).filter((b) => b.x > -60);
    setFrame((n) => (n + 1) % 1e6);
  });

  const tt = elapsed.current;
  const mh = MON_H, mw = MON_W;
  const lean = Math.max(-6, Math.min(4, -monV.current / 60));
  const onGround = y.current <= 0.5;
  return (
    <div className="mg mg--asia" onPointerDown={(e: RPE<HTMLDivElement>) => { e.preventDefault(); jump(); }}>
      <BackdropFade src={`${ASIA_ART}/meadow.jpg`} amount={smooth((tt / GM.TIME - 0.15) / 0.85)} live />
      <Timer left={left} total={GM.TIME} />
      <div className="mg__stats"><span>{'💚'.repeat(Math.max(0, lives.current))}</span><span className="small">Run! Jump the rubble (Space, ↑ or tap). Every hit lets the monster closer.</span></div>
      <svg viewBox={`0 0 ${GM.W} ${GM.H}`} className="mg-svg monster-run">
        {pebbles.current.map((p) => <image key={p.id} href={p.src} x={p.x} y={GM.GROUND + 10 + (p.id % 3) * 14} width={p.s * p.r} height={p.s} opacity={0.85} />)}
        {/* The monster: bobbing, swaying, reaching for you. */}
        <g transform={`translate(${monsterX()} ${GM.GROUND - mh + 26 + Math.sin(tt * 3.2) * 6}) rotate(${Math.sin(tt * 1.6) * 3 + lean} ${mw / 2} ${mh})`}>
          <ellipse cx={mw / 2} cy={mh - 8} rx={mw * 0.36} ry={16} fill="#1a0f05" opacity={0.3} />
          <image href={MONSTER_ART.src} x={0} y={0} width={mw} height={mh} />
        </g>
        {bits.current.map((b) => (
          <g key={b.id} transform={`translate(${b.x} ${b.y}) rotate(${b.rot})`}><image href={artSrc(b.src)} x={(-b.s * b.r) / 2} y={-b.s / 2} width={b.s * b.r} height={b.s} /></g>
        ))}
        {obs.current.map((o) => (
          <g key={o.id}>
            <ellipse cx={o.x} cy={GM.GROUND + 4} rx={o.w * 0.45} ry={6} fill="#1a0f05" opacity={0.3} />
            <image href={artSrc(o.src)} x={o.x - o.w / 2} y={GM.GROUND - o.h + 6} width={o.w} height={o.h} />
          </g>
        ))}
        <g transform={`translate(${GM.PX} ${GM.GROUND - y.current - (onGround ? Math.abs(Math.sin(tt * 15)) * 6 : 0)})`} opacity={inv.current > 0 && Math.floor(inv.current * 10) % 2 ? 0.4 : 1}>
          <ellipse cx={0} cy={y.current + 4} rx={30 * Math.max(0.4, 1 - y.current / 300)} ry={7} fill="#1a0f05" opacity={0.3} />
          <image href={`/ibas/${me as IbaId}.png`} x={-46} y={-90} width={92} height={92} />
        </g>
      </svg>
    </div>
  );
}
