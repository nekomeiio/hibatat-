import { useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { BackdropFade, Pad, rand, useKeys, useLoop, useOnce, usePartners } from './kit';
import { Timer, useCountdown } from './useCountdown';

// ---------------------------------------------------------------- Save the Chicks (timed, co-op)

const CHICK_TIME = 30;
const PEN = '/games/antarctica';
/** Chick sprites face down (+y) in the art; sizes are in scene units. */
const CHICK_ART = [0, 1, 2, 3].map((i) => `${PEN}/chick-${i}.webp`);
const CHICK_SIZE = 30;
/** The floe image is 900×618; its walkable top is an ellipse of rx = r, ry = r × FLOE_SQUASH. */
const FLOE_RATIO = 900 / 618;
const FLOE_SQUASH = 0.6;

type ChickMode = 'walk' | 'pause' | 'return' | 'fall';
type Chick = {
  id: number; art: string; x: number; y: number; heading: number; speed: number;
  mode: ChickMode; timer: number; phase: number; tx: number; ty: number; lost: boolean; fallT: number; fx: number; fy: number;
};

const inside = (x: number, y: number, r: number) => Math.hypot(x / r, y / (r * FLOE_SQUASH)) <= 1;

export function SaveChicks({ onFinish, partners }: GameProps) {
  const count = 5 + partners.length;
  const chicksRef = useRef<Chick[]>(Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + rand(-0.3, 0.3), d = rand(38, 60);
    return { id: i, art: CHICK_ART[i % CHICK_ART.length], x: Math.cos(a) * d, y: Math.sin(a) * d * FLOE_SQUASH, heading: rand(0, Math.PI * 2), speed: 0,
      mode: 'pause', timer: rand(0.3, 1.2), phase: rand(0, 6), tx: 0, ty: 0, lost: false, fallT: 0, fx: 0, fy: 0 };
  }));
  const [, setFrame] = useState(0);
  const [radius, setRadius] = useState(150);
  const elapsed = useRef(0);
  const { finish, done } = useOnce(onFinish);
  const lostRef = useRef(0);
  const left = useCountdown(CHICK_TIME, () => finish(lostRef.current <= 1, lostRef.current === 0 ? 10 : 0));

  useLoop((dt) => {
    if (done.current) return;
    elapsed.current += dt;
    const t = elapsed.current / CHICK_TIME;
    const r = 150 - t * 75;
    setRadius(r);
    const all = chicksRef.current;
    for (const c of all) {
      if (c.lost) continue;
      if (c.mode === 'fall') {
        // Slip off the edge, tip forward and drop into the water.
        c.fallT += dt;
        c.x += c.fx * dt; c.y += c.fy * dt;
        if (c.fallT > 0.7) { c.lost = true; lostRef.current += 1; if (lostRef.current >= 2) finish(false); }
        continue;
      }
      c.timer -= dt;
      if (c.mode === 'pause') {
        // Standing still, looking around: small head turns.
        c.speed = Math.max(0, c.speed - dt * 120);
        c.heading += Math.sin(elapsed.current * 2.3 + c.id) * dt * 0.8;
        if (c.timer <= 0) {
          c.mode = 'walk'; c.timer = rand(0.9, 2.4);
          // Curiosity pulls them toward the bright water more as the ice shrinks.
          const out = Math.atan2(c.y / FLOE_SQUASH, c.x);
          const pull = 0.35 + t * 0.5;
          const turn = Math.atan2(Math.sin(out - c.heading), Math.cos(out - c.heading));
          c.heading += turn * pull + rand(-0.9, 0.9);
        }
      } else if (c.mode === 'walk') {
        c.speed += (rand(24, 34) + t * 14 - c.speed) * Math.min(1, dt * 3);
        c.heading += rand(-1.6, 1.6) * dt;
        if (c.timer <= 0) { c.mode = 'pause'; c.timer = rand(0.5, 1.4); }
      } else if (c.mode === 'return') {
        // Hurrying back to mum: quick little steps straight to the target.
        const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
        c.heading = Math.atan2(dy, dx);
        c.speed += (95 - c.speed) * Math.min(1, dt * 6);
        if (d < 4) { c.mode = 'pause'; c.timer = rand(1.2, 2.2); c.speed = 0; }
      }
      const vx = Math.cos(c.heading) * c.speed, vy = Math.sin(c.heading) * c.speed * FLOE_SQUASH;
      c.x += vx * dt; c.y += vy * dt;
      // Waddle: one sway per step, steps get quicker with speed.
      c.phase += dt * (c.speed > 1 ? 4 + c.speed / 9 : 0) * Math.PI;
      // Keep a little personal space.
      for (const o of all) {
        if (o === c || o.lost || o.mode === 'fall') continue;
        const ox = c.x - o.x, oy = (c.y - o.y) / FLOE_SQUASH, od = Math.hypot(ox, oy);
        if (od > 0 && od < 20) { c.x += (ox / od) * (20 - od) * 0.5; c.y += (oy / od) * (20 - od) * 0.5 * FLOE_SQUASH; }
      }
      if (!inside(c.x, c.y, r)) {
        c.mode = 'fall'; c.fallT = 0;
        const n = Math.hypot(c.x, c.y / FLOE_SQUASH) || 1;
        c.fx = (c.x / n) * 40; c.fy = (c.y / FLOE_SQUASH / n) * 40 * FLOE_SQUASH + 30;
      }
    }
    setFrame((f) => f + 1);
  });

  const gather = (id: number) => {
    const c = chicksRef.current.find((x) => x.id === id);
    if (!c || c.lost || c.mode === 'fall' || done.current) return;
    const a = rand(0, Math.PI * 2), d = rand(14, Math.max(18, radius * 0.3));
    c.mode = 'return'; c.tx = Math.cos(a) * d; c.ty = 6 + Math.sin(a) * d * FLOE_SQUASH;
  };
  usePartners(partners, 2600, () => {
    const far = chicksRef.current.filter((c) => !c.lost && c.mode !== 'fall' && c.mode !== 'return').sort((a, b) => Math.hypot(b.x, b.y / FLOE_SQUASH) - Math.hypot(a.x, a.y / FLOE_SQUASH))[0];
    if (far) gather(far.id);
  });

  const chicks = chicksRef.current;
  const lost = chicks.filter((c) => c.lost).length;
  const floeW = (radius * 2) / 0.92;
  const floeH = floeW / FLOE_RATIO;
  const deg = (rad: number) => (rad * 180) / Math.PI;
  return (
    <div className="mg mg--ice mg--antarctica">
      {/* Holding out turns the stormy night into a clear day. */}
      <BackdropFade src="/games/antarctica/ice-day.jpg" amount={elapsed.current / CHICK_TIME} live />
      <Timer left={left} total={CHICK_TIME} />
      <div className="mg__stats"><span>🐣 safe {chicks.length - lost}/{chicks.length}</span><span className="small">The ice is melting. Tap chicks waddling toward the edge to send them back to mum.</span></div>
      <svg viewBox="-300 -160 600 320" className="mg-svg chicks-scene">
        <defs>
          <radialGradient id="chick-sea" cx="50%" cy="45%" r="75%">
            <stop offset="0" stopColor="#3d8cc4" /><stop offset="1" stopColor="#173e66" />
          </radialGradient>
        </defs>
        <rect x={-300} y={-160} width={600} height={320} fill="url(#chick-sea)" />
        {[-110, -40, 30, 100].map((y, i) => <path key={y} className="chicks-scene__wave" style={{ animationDelay: `${i * 0.9}s` }} d={`M-300 ${y} q 40 -6 80 0 t 80 0 t 80 0 t 80 0 t 80 0 t 80 0 t 80 0 t 80 0`} />)}
        <image href={`${PEN}/floe.webp`} x={-floeW / 2} y={-floeH / 2 + floeH * 0.04} width={floeW} height={floeH} />
        {chicks.map((c) => c.lost && <circle key={`s${c.id}`} className="chicks-scene__splash" cx={c.x} cy={c.y} r={10} />)}
        {/* Mum stays in the middle, looking around. */}
        <g transform={`translate(0 -4) rotate(${Math.sin(elapsed.current * 0.9) * 8})`}>
          <ellipse cx={3} cy={8} rx={20} ry={9} fill="#174a7a" opacity={0.25} />
          <image href={`${PEN}/adult.webp`} x={-23} y={-20} width={46} height={40} />
        </g>
        {[...chicks].sort((a, b) => a.y - b.y).map((c) => {
          if (c.lost) return null;
          const sway = Math.sin(c.phase) * (c.speed > 1 ? 11 : 0);
          const lift = Math.abs(Math.sin(c.phase)) * (c.speed > 1 ? 1.4 : 0);
          const fall = c.mode === 'fall' ? c.fallT / 0.7 : 0;
          return (
            <g key={c.id} className="chick" style={{ cursor: 'pointer', opacity: 1 - fall * 0.9 }} onPointerDown={() => gather(c.id)}>
              <circle cx={c.x} cy={c.y} r={20} fill="transparent" />
              <ellipse cx={c.x + 2} cy={c.y + 5} rx={11 * (1 - fall * 0.5)} ry={5} fill="#174a7a" opacity={0.28 * (1 - fall)} />
              <g transform={`translate(${c.x} ${c.y - lift + fall * 6}) rotate(${deg(Math.atan2(Math.sin(c.heading) * FLOE_SQUASH, Math.cos(c.heading))) - 90 + sway}) scale(${1 - fall * 0.35} ${(1 - fall * 0.35) * (1 + lift * 0.02)})`}>
                <image href={c.art} x={-CHICK_SIZE / 2} y={-CHICK_SIZE / 2} width={CHICK_SIZE} height={CHICK_SIZE} />
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- Melting Platforms (goal)

const FW = 8, FH = 4;
type Floe = { alive: boolean; thin: boolean; melt: number | null };

/** A fresh board where the token floe (far shore, `tokenRow`) can be reached without stepping on the rest of the far shore. */
function makeFloes(tokenRow: number): Floe[][] {
  for (let a = 0; a < 80; a++) {
    const g: Floe[][] = Array.from({ length: FH }, () => Array.from({ length: FW }, () => ({ alive: Math.random() < 0.72, thin: Math.random() < 0.3, melt: null })));
    for (let r = 0; r < FH; r++) { g[r][0] = { alive: true, thin: false, melt: null }; g[r][FW - 1] = { alive: true, thin: false, melt: null }; }
    const seen = new Set<string>(); const q: [number, number][] = [];
    for (let r = 0; r < FH; r++) { q.push([r, 0]); seen.add(`${r},0`); }
    while (q.length) {
      const [r, c] = q.shift()!;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (nc < FW - 1 && g[nr]?.[nc]?.alive && !seen.has(`${nr},${nc}`)) { seen.add(`${nr},${nc}`); q.push([nr, nc]); }
      }
    }
    if (seen.has(`${tokenRow},${FW - 2}`)) return g;
  }
  return Array.from({ length: FH }, () => Array.from({ length: FW }, () => ({ alive: true, thin: false, melt: null })));
}

const MAX_FALLS = 3;

export function MeltingPlatforms({ onFinish, me }: GameProps) {
  // One spot on the far shore holds the token: reaching it is the only way to win.
  const [tokenRow] = useState(() => Math.floor(Math.random() * FH));
  const [floes, setFloes] = useState(() => makeFloes(tokenRow));
  const [note, setNote] = useState<string | null>(null);
  const [reached, setReached] = useState(0);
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
      const f = falls + 1;
      setFalls(f);
      if (f >= MAX_FALLS) { posRef.current = [-1, -1]; setPos([-1, -1]); finish(false); return; }
      const fresh = makeFloes(tokenRow);
      floesRef.current = fresh;
      setFloes(fresh);
      posRef.current = [1, 0];
      setPos([1, 0]);
      return;
    }
    floesRef.current = n;
    setFloes(n);
  });

  const step = (dr: number, dc: number) => {
    if (done.current) return;
    // Read the live position and ice, not this render's copy, so quick key presses chain one after another.
    const [r, c] = posRef.current, nr = r + dr, nc = c + dc;
    const f = floesRef.current[nr]?.[nc];
    if (!f || !f.alive) return;
    posRef.current = [nr, nc];
    setPos([nr, nc]);
    setReached((m) => Math.max(m, nc));
    if (nc === FW - 1) {
      if (nr === tokenRow) { setReached(FW); return finish(true, Math.max(0, 10 - falls * 4)); }
      // Any other spot on the far shore: the token's out of reach and the crossing has failed.
      setNote('Wrong landing — the token was on another floe!');
      return finish(false);
    }
    if (nc !== 0 && f.melt === null) {
      const g = floesRef.current.map((row, rr) => row.map((x, cc) => (rr === nr && cc === nc ? { ...x, melt: x.thin ? 0.9 : 1.8 } : x)));
      floesRef.current = g;
      setFloes(g);
    }
  };
  const dir: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  useKeys((k) => dir[k] && step(...dir[k]));

  return (
    <div className="mg mg--ice mg--antarctica">
      <BackdropFade src="/games/antarctica/ice-day.jpg" amount={reached / FW} />
      <div className="mg__stats"><span className={falls >= MAX_FALLS - 1 ? 'is-warn' : ''}>🧊 falls {falls}/{MAX_FALLS}</span><span className="small">{note ?? 'Reach the floe with the token before the ice melts. Any other landing — or 3 falls — and you lose.'}</span></div>
      <div className="grid-board grid-board--ice" style={{ gridTemplateColumns: `repeat(${FW}, 1fr)` }}>
        {floes.flatMap((row, r) => row.map((f, c) => {
          const here = pos[0] === r && pos[1] === c;
          const adj = Math.abs(pos[0] - r) + Math.abs(pos[1] - c) === 1;
          const shore = c === 0 || c === FW - 1;
          return (
            <button key={`${r}-${c}`} className={`cell floe ${f.alive ? '' : 'floe--gone'} ${f.thin ? 'floe--thin' : ''} ${shore ? 'floe--shore' : ''} ${adj && f.alive ? 'is-adj' : ''}`}
              style={f.melt !== null ? { ['--ice' as string]: 0.6 + (f.melt / (f.thin ? 0.9 : 1.8)) * 0.4 } : undefined}
              onClick={() => adj && step(r - pos[0], c - pos[1])}
              aria-label={`Row ${r + 1}, column ${c + 1}: ${here ? 'you are here' : !f.alive ? 'open water' : `${shore ? 'shore' : f.thin ? 'thin ice' : 'ice'}${f.melt !== null ? ', melting' : ''}${c === FW - 1 && r === tokenRow ? ', token' : ''}`}`}>
              {c === FW - 1 && r === tokenRow && !here && <span className="floe__token" aria-label="token">{"\u2744\uFE0E"}</span>}
              {here && <img className="cell__me" src={`/ibas/${me}.png`} alt="you" />}
            </button>
          );
        }))}
      </div>
      <Pad onDir={(k) => dir[k] && step(...dir[k])} />
    </div>
  );
}

// ---------------------------------------------------------------- Ice Stacking (relaxed)

/** The supplied ice-block texture (543×82), drawn in three slices so its bevelled ends keep their shape at any width. */
const BLOCK = { src: '/games/antarctica/ice-block.webp', w: 543, h: 82, cap: 40 };

function IceBlock({ x, y, w, h, className, opacity, transform }: { x: number; y: number; w: number; h: number; className?: string; opacity?: number; transform?: string }) {
  const cap = Math.min((BLOCK.cap * h) / BLOCK.h, w / 2);
  const img = <image href={BLOCK.src} width={BLOCK.w} height={BLOCK.h} />;
  return (
    <g className={className} data-x={x} data-w={w} opacity={opacity} transform={transform}>
      <svg x={x} y={y} width={cap} height={h} viewBox={`0 0 ${BLOCK.cap} ${BLOCK.h}`} preserveAspectRatio="none">{img}</svg>
      {w - 2 * cap > 0 && <svg x={x + cap} y={y} width={w - 2 * cap} height={h} viewBox={`${BLOCK.cap} 0 ${BLOCK.w - 2 * BLOCK.cap} ${BLOCK.h}`} preserveAspectRatio="none">{img}</svg>}
      <svg x={x + w - cap} y={y} width={cap} height={h} viewBox={`${BLOCK.w - BLOCK.cap} 0 ${BLOCK.cap} ${BLOCK.h}`} preserveAspectRatio="none">{img}</svg>
    </g>
  );
}

export function IceStacking({ onFinish }: GameProps) {
  const GOAL = 10;
  const [stack, setStack] = useState<{ x: number; w: number }[]>([{ x: 200, w: 200 }]);
  const [cx, setCx] = useState(0);
  const [perfect, setPerfect] = useState(0);
  const [falling, setFalling] = useState<{ x: number; w: number; y: number } | null>(null);
  const dirRef = useRef(1), xRef = useRef(0);
  const { finish, done } = useOnce(onFinish);
  const top = stack[stack.length - 1];
  const dropping = useRef(false);

  useLoop((dt) => {
    if (falling) setFalling((f) => (f && f.y < 400 ? { ...f, y: f.y + dt * 400 } : null));
    if (done.current) return;
    dropping.current = false;
    xRef.current += dirRef.current * dt * (180 + stack.length * 14);
    if (xRef.current < 0 || xRef.current + top.w > 600) dirRef.current *= -1;
    xRef.current = Math.max(0, Math.min(600 - top.w, xRef.current));
    setCx(xRef.current);
  });

  const drop = () => {
    // One drop per frame, so a double tap can't place two blocks at the same spot.
    if (done.current || dropping.current) return;
    dropping.current = true;
    // The block lands exactly where it was dropped: only the part over the last piece stays.
    const x = xRef.current;
    const a = Math.max(x, top.x), b = Math.min(x + top.w, top.x + top.w);
    if (b - a <= 0) {
      // Missed the stack entirely: the block falls into the sea and the tower is lost.
      setFalling({ x, w: top.w, y: 40 });
      done.current = true;
      setTimeout(() => onFinish(false), 900);
      return;
    }
    const block = { x: a, w: b - a };
    if (Math.abs(x - top.x) < 2) setPerfect((p) => p + 1);
    else setFalling({ x: x < top.x ? x : b, w: top.w - (b - a), y: 40 });
    const n = [...stack, block];
    setStack(n);
    xRef.current = 0; dirRef.current = 1;
    if (n.length - 1 >= GOAL) finish(true, Math.min(10, perfect * 3));
  };
  useKeys((k) => k === ' ' && drop());

  const H = 18, base = 300;
  const shift = Math.max(0, stack.length - 9) * H;
  return (
    <div className="mg mg--ice mg--antarctica mg--ice-stack" onPointerDown={drop}>
      {/* Each block placed brightens the stormy night towards a clear day. */}
      <BackdropFade src="/games/antarctica/ice-day.jpg" amount={(stack.length - 1) / GOAL} />
      <div className="mg__stats"><span>🧱 {stack.length - 1}/{GOAL}</span><span className="small">Tap (or Space) to drop the ice block. Line it up — overhangs break off.</span><span>perfect {perfect}</span></div>
      <svg viewBox="0 0 600 320" className="mg-svg">
        <g transform={`translate(0 ${shift})`}>
          {stack.map((s, i) => <IceBlock key={i} className="ice-blk" x={s.x} y={base - (i + 1) * H} w={s.w} h={H} />)}
          <IceBlock className="ice-blk is-moving" x={cx} y={base - (stack.length + 1) * H - 12} w={top.w} h={H} opacity={0.92} />
        </g>
        {falling && <IceBlock x={falling.x} y={falling.y + 160} w={falling.w} h={H} opacity={0.7} transform={`rotate(${falling.y / 6} ${falling.x} ${falling.y + 160})`} />}
      </svg>
    </div>
  );
}

