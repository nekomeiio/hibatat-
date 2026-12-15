import { useEffect, useRef, useState, type PointerEvent as RPE } from 'react';
import type { GameProps } from './Shell';
import { BackdropFade, svgPoint, useKeys, useLoop, usePartners } from './kit';
import { Timer, useCountdown } from './useCountdown';
import { ASIA_ART, BIN_ART, SORT_ART, artSrc, type BinId } from './asiaArt';

/** Slingshot sorting: pull the rubbish back, aim, and let go to fling it into the right recycling bin. */
const GOAL = 12;
/** Each co-op partner adds this many items to the shared objective. */
const PER_PARTNER = 6;
const TIME = 60;
const MAX_MISTAKES = 5;

// Scene, in SVG units.
const W = 1000, H = 560;
const G = 1700; // gravity, units/s²
const LAUNCH = { x: 500, y: 462 };
const ITEM_W = 92;
const BIN_W = 168;
const BINS: { id: BinId; x: number }[] = [
  { id: 'paper', x: 170 }, { id: 'plastic', x: 390 }, { id: 'metal', x: 610 }, { id: 'glass', x: 830 },
];
const BIN_H = (id: BinId) => BIN_W / BIN_ART[id].r;
const BIN_BOTTOM = 372;
/** The lid surface an item has to come down onto to go in. */
const LID_Y = (id: BinId) => BIN_BOTTOM - BIN_H(id) + 26;

// Slingshot.
/** Grab the item from this far away (generous, so a pick-up never misses). */
const GRAB_R = 150;
/** Longest pull that counts; pulling further doesn't add power. */
const MAX_PULL = 150;
/** Shorter pulls than this put the item back down instead of throwing it. */
const MIN_PULL = 24;
/** Launch speed per unit of pull. */
const POWER = 10.5;
/** How far the item itself moves back with the pull (the band stretches the rest). */
const HOLD_SHIFT = 0.45;
/** Physics runs in fixed steps, so the preview and the real throw follow exactly the same path. */
const STEP = 1 / 240;
const MAX_FLIGHT_S = 3;

/** The moving part of a throw: everything the physics reads or writes. */
type Body = { x: number; y: number; vx: number; vy: number; scale: number };
type Hit = { kind: 'in'; bin: BinId } | { kind: 'rim' } | { kind: 'miss' } | null;

/**
 * One physics step, used by both the live throw and the aiming preview.
 * Gravity, a perspective shrink as it rises toward the bins, landing on a lid, or clipping a rim and bouncing off.
 */
function step(b: Body): Hit {
  const prevY = b.y;
  b.vy += G * STEP;
  b.x += b.vx * STEP; b.y += b.vy * STEP;
  b.scale = Math.min(b.scale, 1 - 0.42 * Math.max(0, Math.min(1, (LAUNCH.y - b.y) / (LAUNCH.y - 140))));
  if (b.vy > 0) {
    for (const bin of BINS) {
      const lid = LID_Y(bin.id);
      if (prevY < lid && b.y >= lid) {
        const off = b.x - bin.x;
        if (Math.abs(off) < BIN_W * 0.4) { b.y = lid; return { kind: 'in', bin: bin.id }; }
        if (Math.abs(off) < BIN_W * 0.5 + ITEM_W * b.scale * 0.35) {
          b.vy = -b.vy * 0.32; b.vx = Math.sign(off || 1) * (Math.abs(b.vx) * 0.5 + 140); b.y = lid - 1;
          return { kind: 'rim' };
        }
      }
    }
  }
  if (b.y > H + 80 || b.x < -120 || b.x > W + 120) return { kind: 'miss' };
  return null;
}

/** Where a throw will go: the dotted path and how it ends, from the very same steps as the real throw. */
function predict(start: Body) {
  const b = { ...start };
  const pts: { x: number; y: number }[] = [];
  let end: Hit = null;
  for (let i = 0; i < MAX_FLIGHT_S / STEP; i++) {
    const h = step(b);
    if (i % 10 === 0) pts.push({ x: b.x, y: b.y });
    if (h && h.kind !== 'rim') { end = h; break; }
  }
  return { pts, end, at: { x: b.x, y: b.y } };
}

type Item = {
  art: (typeof SORT_ART)[number];
  body: Body;
  rot: number; spin: number;
  state: 'ready' | 'held' | 'flying' | 'in';
  fade: number; into?: BinId;
};

const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const restBody = (): Body => ({ x: LAUNCH.x, y: LAUNCH.y, vx: 0, vy: 0, scale: 1 });
const newItem = (prev?: Item): Item => {
  let art = SORT_ART[Math.floor(Math.random() * SORT_ART.length)];
  while (prev && art.src === prev.art.src) art = SORT_ART[Math.floor(Math.random() * SORT_ART.length)];
  return { art, body: restBody(), rot: 0, spin: 0, state: 'ready', fade: 0 };
};
const itemH = (it: Item) => Math.min(ITEM_W / it.art.r, ITEM_W * 1.25);

/** The pull, clamped to the slingshot's reach: from the rest spot back to the pointer. */
const clampPull = (dx: number, dy: number) => {
  const len = Math.hypot(dx, dy);
  const k = len > MAX_PULL ? MAX_PULL / len : 1;
  return { dx: dx * k, dy: dy * k, len: Math.min(len, MAX_PULL) };
};
/** The body a pull launches: from where the item is held, opposite the pull, faster the further back. */
const launchFrom = (dx: number, dy: number): Body => ({
  x: LAUNCH.x + dx * HOLD_SHIFT, y: LAUNCH.y + dy * HOLD_SHIFT, vx: -dx * POWER, vy: -dy * POWER, scale: 1,
});

/** Keys 1–4: a throw from the rest spot that lands on that bin's lid, solved with the same physics. */
const keyThrow = (x: number, id: BinId): Body => {
  const lid = LID_Y(id);
  let vx = (x - LAUNCH.x) / 1.2;
  for (let n = 0; n < 4; n++) {
    const b: Body = { ...restBody(), vx, vy: -1240 };
    let t = 0;
    while (t < MAX_FLIGHT_S && !(b.vy > 0 && b.y >= lid)) {
      b.vy += G * STEP; b.x += b.vx * STEP; b.y += b.vy * STEP; t += STEP;
    }
    vx += (x - b.x) / Math.max(0.3, t);
  }
  return { ...restBody(), vx, vy: -1240 };
};

export function WasteSorting({ onFinish, partners }: GameProps) {
  const goal = GOAL + PER_PARTNER * partners.length;
  const [, setFrame] = useState(0);
  const item = useRef<Item>(newItem());
  /** The active pull: which pointer holds the item and how far back it's drawn. */
  const grab = useRef<{ id: number; dx: number; dy: number } | null>(null);
  const sorted = useRef(0);
  const helped = useRef<Record<string, number>>({});
  const mistakes = useRef(0);
  const bump = useRef<{ bin: BinId; good: boolean; t: number } | null>(null);
  const note = useRef<{ text: string; good: boolean; t: number } | null>(null);
  const done = useRef(false);
  const acc = useRef(0);
  const total = () => sorted.current + Object.values(helped.current).reduce((a, b) => a + b, 0);

  const end = (success: boolean) => {
    if (done.current) return;
    done.current = true;
    grab.current = null;
    const all = total();
    setTimeout(() => onFinish(success, success && mistakes.current === 0 ? 10 : 0, success && partners.length ? sorted.current / Math.max(1, all) : undefined), 500);
  };
  const left = useCountdown(TIME, () => end(false));

  /** Send the item flying with this body. Only a ready or held item can be thrown, so it can't go twice. */
  const launch = (b: Body) => {
    const it = item.current;
    if (done.current || (it.state !== 'ready' && it.state !== 'held')) return;
    it.body = b; it.spin = b.vx * 0.35; it.state = 'flying'; acc.current = 0;
  };
  const throwTo = (bin: BinId) => {
    if (item.current.state !== 'ready') return;
    launch(keyThrow(BINS.find((x) => x.id === bin)!.x, bin));
  };
  useKeys((k) => { const i = ['1', '2', '3', '4'].indexOf(k); if (i >= 0) throwTo(BINS[i].id); });

  const land = (bin: BinId) => {
    const it = item.current;
    it.state = 'in'; it.into = bin; it.fade = 0;
    const good = it.art.bin === bin;
    bump.current = { bin, good, t: performance.now() };
    if (good) {
      sorted.current += 1;
      note.current = { text: '+1', good: true, t: performance.now() };
      if (total() >= goal) end(true);
    } else {
      mistakes.current += 1;
      note.current = { text: `Wrong bin — that goes in ${it.art.bin}`, good: false, t: performance.now() };
      if (mistakes.current >= MAX_MISTAKES) end(false);
    }
  };

  useLoop((dt) => {
    const it = item.current;
    if (it.state === 'flying') {
      // Fixed steps: exactly the path the dotted line showed.
      acc.current += Math.min(dt, 0.05);
      while (acc.current >= STEP && it.state === 'flying') {
        acc.current -= STEP;
        it.rot += it.spin * STEP;
        const h = step(it.body);
        if (h?.kind === 'rim') it.spin *= -0.6;
        else if (h?.kind === 'in') land(h.bin);
        else if (h?.kind === 'miss') {
          // Missed everything: it comes back to the pad to try again.
          note.current = { text: 'Missed — try again', good: true, t: performance.now() };
          item.current = { ...newItem(), art: it.art };
        }
      }
    } else if (it.state === 'in') {
      it.fade += dt * 4;
      it.body.y += dt * 120;
      if (it.fade >= 1) item.current = newItem(it);
    } else if (it.state === 'ready') {
      it.fade = Math.min(1, it.fade + dt * 5);
    }
    setFrame((f) => (f + 1) % 1e6);
  });

  // ---- Input: pick up, pull back, let go. Every path out of "held" either throws or puts the item back.
  const pull = (e: { clientX: number; clientY: number }, svg: SVGSVGElement) => {
    const p = svgPoint({ clientX: e.clientX, clientY: e.clientY, currentTarget: svg }, W, H);
    return clampPull(p.x - grabAt.current.x, p.y - grabAt.current.y);
  };
  /** Where on the item you grabbed it, so picking it up never makes it jump. */
  const grabAt = useRef({ x: 0, y: 0 });
  const svgRef = useRef<SVGSVGElement>(null);

  const release = (throwIt: boolean) => {
    const g = grab.current;
    const it = item.current;
    grab.current = null;
    if (!g || it.state !== 'held') return;
    const { dx, dy, len } = clampPull(g.dx, g.dy);
    if (throwIt && len >= MIN_PULL) { launch(launchFrom(dx, dy)); return; }
    // Not pulled back far enough (or the gesture was cancelled): back onto the pad, ready again.
    it.state = 'ready'; it.body = restBody();
    if (throwIt) note.current = { text: 'Pull back further to throw', good: true, t: performance.now() };
  };

  const onDown = (e: RPE<SVGSVGElement>) => {
    const it = item.current;
    if (done.current || it.state !== 'ready' || grab.current) return;
    const p = svgPoint(e, W, H);
    if (Math.hypot(p.x - it.body.x, p.y - it.body.y) > GRAB_R) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the window listener below still catches the release */ }
    grabAt.current = { x: p.x, y: p.y };
    grab.current = { id: e.pointerId, dx: 0, dy: 0 };
    it.state = 'held'; it.fade = 1;
  };
  const onMove = (e: RPE<SVGSVGElement>) => {
    const g = grab.current;
    if (!g || e.pointerId !== g.id) return;
    const { dx, dy } = pull(e, e.currentTarget);
    g.dx = dx; g.dy = dy;
  };
  const onUp = (e: RPE<SVGSVGElement>) => { if (grab.current && e.pointerId === grab.current.id) release(true); };
  const onCancel = (e: RPE<SVGSVGElement>) => { if (grab.current && e.pointerId === grab.current.id) release(false); };

  // A release outside the game (or a lost capture) still throws — the item can never be left stuck in your hand.
  useEffect(() => {
    const up = (e: PointerEvent) => {
      const g = grab.current;
      if (!g || e.pointerId !== g.id) return;
      if (svgRef.current) { const p = pull(e, svgRef.current); g.dx = p.dx; g.dy = p.dy; }
      release(true);
    };
    const blur = () => release(false);
    window.addEventListener('pointerup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('pointerup', up); window.removeEventListener('blur', blur); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  usePartners(partners, 3200, (who) => {
    if (done.current) return;
    helped.current = { ...helped.current, [who]: (helped.current[who] ?? 0) + 1 };
    if (total() >= goal) end(true);
  });

  const it = item.current;
  const now = performance.now();
  const n = total();
  const ih = itemH(it);
  const g = grab.current;
  const held = it.state === 'held' && g;
  const p = held ? clampPull(g.dx, g.dy) : null;
  const armed = !!p && p.len >= MIN_PULL;
  // While held, the item sits where it's drawn back to; the preview starts from exactly there.
  const shown = held && p ? { x: LAUNCH.x + p.dx * HOLD_SHIFT, y: LAUNCH.y + p.dy * HOLD_SHIFT } : { x: it.body.x, y: it.body.y };
  const path = armed && p ? predict(launchFrom(p.dx, p.dy)) : null;
  const aimBin = path?.end?.kind === 'in' ? path.end.bin : null;
  const power = p ? p.len / MAX_PULL : 0;
  const scale = it.body.scale * (held ? 1.12 : 1);
  const itemEl = (
    <g transform={`translate(${shown.x} ${shown.y}) rotate(${held ? -p!.dx * 0.08 : it.rot}) scale(${scale})`} opacity={it.state === 'in' ? 1 - it.fade : it.state === 'ready' ? it.fade : 1}
      className={`toss__item ${held ? 'is-held' : ''} ${it.state === 'ready' ? 'is-ready' : ''}`}>
      <image href={artSrc(it.art.src)} x={-ITEM_W / 2} y={-ih / 2} width={ITEM_W} height={ih} />
    </g>
  );
  const POSTS = [{ x: LAUNCH.x - 62, y: LAUNCH.y + 14 }, { x: LAUNCH.x + 62, y: LAUNCH.y + 14 }];
  return (
    <div className="mg mg--asia">
      <BackdropFade src={`${ASIA_ART}/meadow.jpg`} amount={smooth(n / goal)} />
      <Timer left={left} total={TIME} />
      <div className="mg__stats">
        <span>♻️ {n}/{goal} sorted</span>
        <span className="small">Grab the item, pull back to aim — the dots show its path — and let go. Keys 1–4 throw straight to a bin.</span>
        <span className={mistakes.current >= MAX_MISTAKES - 1 ? 'is-warn' : ''}>mistakes {mistakes.current}/{MAX_MISTAKES}</span>
      </div>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className={`mg-svg toss ${held ? 'is-pulling' : ''}`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}>
        {/* Items going into a bin pass behind its front. */}
        {it.state === 'in' && itemEl}
        {BINS.map((b, i) => {
          const h = BIN_H(b.id);
          const hit = bump.current && bump.current.bin === b.id ? Math.max(0, 1 - (now - bump.current.t) / 420) : 0;
          const good = bump.current?.good;
          const squash = good ? 1 - Math.sin(hit * Math.PI) * 0.06 : 1;
          const shake = !good && hit ? Math.sin(hit * 40) * 6 * hit : 0;
          return (
            <g key={b.id} transform={`translate(${b.x + shake} ${BIN_BOTTOM}) scale(${2 - squash} ${squash})`} className={aimBin === b.id ? 'toss__bin is-target' : 'toss__bin'}>
              <ellipse cx={0} cy={4} rx={BIN_W * 0.46} ry={12} fill="#1c2a1c" opacity={0.28} />
              <image href={artSrc(BIN_ART[b.id].src)} x={-BIN_W / 2} y={-h} width={BIN_W} height={h} style={!good && hit ? { filter: `drop-shadow(0 0 ${12 * hit}px #ff5a3c)` } : good && hit ? { filter: `drop-shadow(0 0 ${12 * hit}px #8ef27a)` } : undefined} />
              <text x={0} y={30} textAnchor="middle" className="toss__key">{i + 1}</text>
            </g>
          );
        })}
        {/* The pad, pulsing while the item is ready to be picked up. */}
        <ellipse cx={LAUNCH.x} cy={LAUNCH.y + 44} rx={74} ry={14} className={`toss__pad ${it.state === 'ready' && it.fade >= 1 ? 'is-ready' : ''}`} />
        {/* Predicted path: the same physics steps the throw will take. */}
        {path && (
          <g className={`toss__path ${aimBin ? 'is-on' : ''}`}>
            {path.pts.map((q, k) => <circle key={k} cx={q.x} cy={q.y} r={Math.max(2.5, 6 - k * 0.18)} opacity={Math.max(0.25, 1 - k * 0.03)} />)}
            <circle className="toss__land" cx={path.at.x} cy={path.at.y} r={14} />
          </g>
        )}
        {/* The slingshot band stretches from the posts to the item. */}
        {held && (
          <g className="toss__band" style={{ ['--power' as string]: power }}>
            {POSTS.map((q, k) => <line key={k} x1={q.x} y1={q.y} x2={shown.x} y2={shown.y + ih * 0.2} />)}
          </g>
        )}
        {POSTS.map((q, k) => <circle key={k} cx={q.x} cy={q.y} r={7} className="toss__post" />)}
        {it.state !== 'in' && itemEl}
        {(it.state === 'ready' || it.state === 'held') && (
          <text x={LAUNCH.x} y={LAUNCH.y + 84} textAnchor="middle" className="toss__name">{it.art.name}</text>
        )}
        {held && (
          <text x={LAUNCH.x + 96} y={LAUNCH.y + 22} textAnchor="start" className={`toss__hint ${armed ? 'is-armed' : ''}`}>
            {armed ? `Let go to throw · ${Math.round(power * 100)}%` : 'Pull back to aim'}
          </text>
        )}
        {note.current && now - note.current.t < 1100 && (
          <text x={W / 2} y={120 - (now - note.current.t) / 40} textAnchor="middle" className={`toss__note ${note.current.good ? 'is-good' : 'is-bad'}`} opacity={1 - (now - note.current.t) / 1100}>{note.current.text}</text>
        )}
      </svg>
    </div>
  );
}
