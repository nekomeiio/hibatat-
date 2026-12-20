import { memo, useEffect, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { isTyping, useLoop, useOnce } from './kit';
import { Timer, useCountdown } from './useCountdown';
import { PANEL_DEPTH, PANEL_LEN, SNAP, SolarSim, TALL, WIDE, houseBox, type Colour } from './solarLogic';

const ART = '/games/europe/solar';
const TIME = 90;
const WIN_HOLD = 2.8;      // seconds of celebration before reporting
const LOSE_HOLD = 1.8;

const TINT: Record<Colour, { base: string; light: string; rgb: string }> = {
  yellow: { base: '#ffcf2e', light: '#fff3a6', rgb: '255, 214, 60' },
  green: { base: '#56dc3c', light: '#c9ffab', rgb: '110, 230, 80' },
  red: { base: '#ff4436', light: '#ffc0b5', rgb: '255, 80, 64' },
};
const NAME: Record<Colour, string> = { yellow: 'Yellow', green: 'Green', red: 'Red' };
/** The lamp art: its size and where its lens is (source pixels). */
const LAMP_ART: Record<Colour, { w: number; h: number; mx: number; my: number }> = {
  yellow: { w: 560, h: 746, mx: 438.0, my: 323.2 },
  green: { w: 560, h: 775, mx: 471.1, my: 339.4 },
  red: { w: 560, h: 778, mx: 458.2, my: 347.6 },
};
const LAMP_H = 250;                    // world px tall
const BEAM_W = 30;
const STAND_W = 112;
const HANDLE = { dx: 78, dy: 64, r: 27 };
const handleAt = (p: { x: number; y: number }) => ({ x: p.x + HANDLE.dx, y: p.y + HANDLE.dy });
/** Handle radius in world units: its art size, but at least 15 screen pixels. */
const handleR = (k: number) => Math.max(HANDLE.r, 15 / k);
const GRAB_R = 104;

/* ---------- art ---------- */
interface Paint {
  bg: HTMLImageElement; lamp: HTMLImageElement; houses: HTMLImageElement[]; lit: HTMLImageElement[];
  face: HTMLImageElement; faceDark: HTMLCanvasElement | null; stand: HTMLImageElement; handle: HTMLImageElement;
  beam: HTMLImageElement; sparkle: HTMLImageElement; burst: HTMLImageElement; burstWin: HTMLImageElement;
  glow: CanvasGradient; houseGlow: CanvasGradient;
}
const load = (n: string) => { const i = new Image(); i.src = `${ART}/${n}.webp`; return i; };
const ready = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;
function makePaint(ctx: CanvasRenderingContext2D, c: Colour, houses: Colour[]): Paint {
  const t = TINT[c];
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, `rgba(${t.rgb}, 0.9)`); glow.addColorStop(0.4, `rgba(${t.rgb}, 0.32)`); glow.addColorStop(1, `rgba(${t.rgb}, 0)`);
  const houseGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  houseGlow.addColorStop(0, 'rgba(255, 244, 190, 0.95)'); houseGlow.addColorStop(0.35, `rgba(${t.rgb}, 0.5)`); houseGlow.addColorStop(1, `rgba(${t.rgb}, 0)`);
  const p: Paint = {
    bg: load('bg'), lamp: load(`lamp-${c}`),
    houses: houses.map((h) => load(`house-${h}`)), lit: houses.map((h) => load(`house-${h}-lit`)),
    face: load(`panel-${c}`), faceDark: null, stand: load(`stand-${c}`), handle: load(`handle-${c}`),
    beam: load(`beam-${c}`), sparkle: load(`sparkle-${c}`), burst: load(`burst-${c}`), burstWin: load('burst-win'),
    glow, houseGlow,
  };
  // The panel's underside (seen as its thickness): the same face, darkened once, reused every frame.
  p.face.onload = () => {
    const cv = document.createElement('canvas');
    cv.width = p.face.naturalWidth; cv.height = p.face.naturalHeight;
    const x = cv.getContext('2d');
    if (!x) return;
    x.drawImage(p.face, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = 'rgba(30, 24, 20, 0.62)';
    x.fillRect(0, 0, cv.width, cv.height);
    p.faceDark = cv;
  };
  return p;
}

/* ---------- pooled particles ---------- */
interface Part { on: boolean; x: number; y: number; vx: number; vy: number; life: number; max: number; s: number; rot: number; vr: number; white: boolean }
const POOL = 220;

interface Scene {
  sim: SolarSim;
  parts: Part[];
  reveal: number;            // how far along the beam the light has travelled
  via: number[];             // the chain the beam took last frame
  flash: number[];           // per panel: 1 → 0 after the light connects
  shake: number[];           // per house: wrong-colour shake, 1 → 0
  wrongT: number; wrongHouse: number; note: string;
  spin: number[];            // per panel: handle spin
  sel: number;
  glow: number;              // win light-up, 0 → 1
  endT: number;              // seconds since the game ended
  dim: number;
}

function emit(sc: Scene, x: number, y: number, vx: number, vy: number, life: number, s: number, white = false) {
  for (const p of sc.parts) if (!p.on) {
    p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = p.max = life; p.s = s; p.rot = Math.random() * 6; p.vr = (Math.random() - 0.5) * 8; p.white = white;
    return;
  }
}

/** Draws the beam texture stretched along one stretch of light, from (0,0) to (len,0) in the current transform. */
function beamStretch(ctx: CanvasRenderingContext2D, pa: Paint, len: number, from: number, time: number) {
  const b = pa.beam;
  if (ready(b)) {
    const sx = b.naturalWidth * 0.06, sw = b.naturalWidth * 0.88;
    const a = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.28 * a; ctx.drawImage(b, sx, 0, sw, b.naturalHeight, 0, -BEAM_W * 1.25, len, BEAM_W * 2.5);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.92 * a; ctx.drawImage(b, sx, 0, sw, b.naturalHeight, 0, -BEAM_W / 2, len, BEAM_W);
    ctx.globalAlpha = a;
  }
  // Gems riding the light outward: the sparkle texture scrolls along the beam.
  const s = pa.sparkle;
  if (ready(s)) {
    const h = BEAM_W * 1.6, scale = s.naturalHeight / h, texW = s.naturalWidth;
    let o = (((from - time * 420) * scale) % texW + texW) % texW;
    let x = 0;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= 0.6;
    while (x < len - 0.5) {
      const take = Math.min(texW - o, (len - x) * scale);
      ctx.drawImage(s, o, 0, take, s.naturalHeight, x, -h / 2, take / scale, h);
      x += take / scale; o = 0;
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'lighter';
}

function draw(ctx: CanvasRenderingContext2D, sc: Scene, pa: Paint, k: number, ox: number, oy: number, dpr: number, W: number, H: number) {
  const sim = sc.sim, pz = sim.puzzle, t = sim.time, colour = pz.colour, L = sim.layout;
  const HOUSE_X = L.houseX, HOUSE_BASE = L.houseBase, HOUSE_W = L.houseW, LAMP = L.lamp;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  // Backdrop: covers the whole box; the play area is fitted inside it.
  if (ready(pa.bg)) {
    const kb = Math.max(W / 1600, H / 900);
    ctx.drawImage(pa.bg, (W - 1600 * kb) / 2, (H - 900 * kb) / 2, 1600 * kb, 900 * kb);
  }
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);

  // Houses, with the winner's glow behind it.
  for (let i = 0; i < 3; i++) {
    const im = pa.houses[i];
    if (!ready(im)) continue;
    const w = HOUSE_W, h = w * im.naturalHeight / im.naturalWidth;
    const won = sim.over === 'won' && i === pz.target;
    const g = won ? sc.glow : 0;
    const sx = sc.shake[i] > 0 ? Math.sin(sc.shake[i] * 34) * 9 * sc.shake[i] : 0;
    if (g > 0) {
      const pulse = 0.85 + 0.15 * Math.sin(t * 4.2);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = g * pulse;
      ctx.translate(HOUSE_X[i], HOUSE_BASE - h * 0.5); ctx.scale(w * 0.95, h * 0.95); ctx.fillStyle = pa.houseGlow; ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    // a little squash-and-stretch as it lights up
    const bounce = won ? 1 + Math.sin(Math.min(1, sc.endT / 0.5) * Math.PI) * 0.05 * (1 - Math.min(1, sc.endT / 0.5)) : 1;
    ctx.save();
    ctx.translate(HOUSE_X[i] + sx, HOUSE_BASE);
    ctx.scale(1 / bounce, bounce);
    ctx.drawImage(im, -w / 2, -h, w, h);
    if (g > 0 && ready(pa.lit[i])) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = g * (0.8 + 0.2 * Math.sin(t * 4.2));
      ctx.drawImage(pa.lit[i], -w / 2, -h, w, h);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // The lamp.
  if (ready(pa.lamp)) {
    const L = LAMP_ART[colour], s = LAMP_H / L.h;
    ctx.globalAlpha = 1 - sc.dim * 0.4;
    ctx.drawImage(pa.lamp, LAMP.x - L.mx * s, LAMP.y - L.my * s, L.w * s, L.h * s);
    ctx.globalAlpha = 1;
  }

  // Stands, then the panels' thickness, then their faces.
  const panels = sim.panels;
  for (let i = 0; i < panels.length; i++) {
    const p = panels[i];
    if (ready(pa.stand)) { const h = STAND_W * pa.stand.naturalHeight / pa.stand.naturalWidth; ctx.drawImage(pa.stand, p.x - STAND_W / 2, p.y + PANEL_DEPTH * 0.45, STAND_W, h); }
    if (sc.sel === i && !sim.over) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 + 0.35 * Math.sin(t * 6)})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + PANEL_DEPTH * 0.45 + 22, STAND_W * 0.62, 26, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  for (let i = 0; i < panels.length; i++) {
    const p = panels[i];
    if (sc.flash[i] > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = sc.flash[i] * 0.9;
      ctx.translate(p.x, p.y); ctx.scale(PANEL_LEN * 0.9, PANEL_LEN * 0.9); ctx.fillStyle = pa.glow; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
    }
    if (pa.faceDark) { ctx.save(); ctx.translate(p.x, p.y + 10); ctx.rotate(p.a); ctx.drawImage(pa.faceDark, -PANEL_LEN / 2, 0, PANEL_LEN, PANEL_DEPTH); ctx.restore(); }
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
    if (ready(pa.face)) ctx.drawImage(pa.face, -PANEL_LEN / 2, 0, PANEL_LEN, PANEL_DEPTH);
    // The mirror: a bright glassy front edge.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillRect(-PANEL_LEN / 2 + 3, -2.5, PANEL_LEN - 6, 5);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(${TINT[colour].rgb}, 0.55)`;
    ctx.fillRect(-PANEL_LEN / 2 + 2, -5, PANEL_LEN - 4, 3);
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }

  // The light.
  const b = sim.beam;
  ctx.globalCompositeOperation = 'lighter';
  const beamAlpha = 1 - sc.dim * 0.6;
  let from = 0;
  for (let s = 0; s + 1 < b.pts.length; s++) {
    const a = b.pts[s], c = b.pts[s + 1], end = b.len[s];
    if (from >= sc.reveal) break;
    const len = Math.min(end, sc.reveal) - from;
    ctx.save(); ctx.globalAlpha = beamAlpha; ctx.translate(a.x, a.y); ctx.rotate(Math.atan2(c.y - a.y, c.x - a.x));
    beamStretch(ctx, pa, len, from, t);
    ctx.restore();
    from = end;
  }
  // flares where the light bounces, and where it lands
  if (ready(pa.burst)) {
    for (let s = 1; s < b.pts.length; s++) {
      if (b.len[s - 1] > sc.reveal) break;
      const q = b.pts[s];
      const last = s === b.pts.length - 1;
      if (last && b.end.kind === 'out') break;
      const size = last ? (b.end.kind === 'house' ? 120 : 46) : 70 + (sc.flash[b.via[s - 1]] ?? 0) * 70;
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(t * 0.8 + s); ctx.globalAlpha = (last && b.end.kind === 'blocked' ? 0.45 : 0.85) * beamAlpha;
      ctx.drawImage(pa.burst, -size / 2, -size / 2, size, size); ctx.restore();
    }
  }
  // the win: a burst over the house and light rising from it into the sky
  if (sim.over === 'won') {
    const i = pz.target, bx = HOUSE_X[i], by = HOUSE_BASE - HOUSE_W * 0.5, e = sc.endT;
    if (ready(pa.burstWin) && e < 1.6) {
      const s = (140 + 360 * (1 - Math.pow(1 - Math.min(1, e / 1.1), 3))) * HOUSE_W / 300;
      ctx.globalAlpha = Math.max(0, 1 - e / 1.6);
      ctx.drawImage(pa.burstWin, bx - s / 2, by - s / 2, s, s * pa.burstWin.naturalHeight / pa.burstWin.naturalWidth);
    }
    const rise = Math.min(1, e / 0.9) * (HOUSE_BASE - HOUSE_W * 0.73 + 40);
    if (rise > 0) {
      ctx.save(); ctx.globalAlpha = 0.75 * sc.glow; ctx.translate(bx + HOUSE_W * 0.127, HOUSE_BASE - HOUSE_W * 0.73); ctx.rotate(-Math.PI / 2);
      beamStretch(ctx, pa, rise, 0, t); ctx.restore();
    }
  }
  ctx.globalAlpha = 1;

  // Particles: gems and sparkles drifting down under gravity.
  for (const p of sc.parts) {
    if (!p.on) continue;
    ctx.globalAlpha = Math.min(1, p.life / (p.max * 0.4));
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    ctx.fillStyle = p.white ? '#fffbe8' : TINT[colour].light;
    ctx.beginPath(); ctx.moveTo(0, -p.s * 1.5); ctx.lineTo(p.s, 0); ctx.lineTo(0, p.s * 1.5); ctx.lineTo(-p.s, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // Handles, on top so they can always be reached.
  if (ready(pa.handle) && !sim.over) {
    for (let i = 0; i < panels.length; i++) {
      const h = handleAt(panels[i]);
      ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(sc.spin[i]);
      const r = handleR(k) * (sc.sel === i ? 1.12 : 1);
      ctx.drawImage(pa.handle, -r, -r, r * 2, r * 2 * pa.handle.naturalHeight / pa.handle.naturalWidth);
      ctx.restore();
    }
  }
  // Wrong colour: a gentle note over the house.
  if (sc.wrongT > 0) {
    const i = sc.wrongHouse, a = Math.min(1, sc.wrongT / 0.4);
    ctx.globalAlpha = a;
    ctx.font = '700 26px Fredoka, Nunito, system-ui, sans-serif'; ctx.textAlign = 'center';
    const y = houseBox(L, i).y0 - 40 - (1.6 - sc.wrongT) * 14;
    ctx.font = `700 ${Math.round(Math.max(26, 17 / k))}px Fredoka, Nunito, system-ui, sans-serif`;
    const half = ctx.measureText(sc.note).width / 2 + 12;
    const x = Math.max(half, Math.min(L.w - half, HOUSE_X[i]));      // keep the note on screen
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(40, 30, 20, 0.75)'; ctx.strokeText(sc.note, x, y);
    ctx.fillStyle = '#fff'; ctx.fillText(sc.note, x, y);
    ctx.globalAlpha = 1;
  }
  if (sc.dim > 0) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = `rgba(16, 22, 48, ${0.42 * sc.dim})`; ctx.fillRect(0, 0, W, H);
  }
}

/** The countdown lives in its own component so its ticks don't re-render the game. */
const SolarTimer = memo(function SolarTimer({ running, onEnd }: { running: boolean; onEnd: () => void }) {
  const left = useCountdown(TIME, onEnd, running);
  return <Timer left={left} total={TIME} />;
});

export function SolarLight({ onFinish }: GameProps) {
  const { done, finish } = useOnce(onFinish);
  const finishRef = useRef(finish);
  finishRef.current = finish;
  const [sc] = useState<Scene>(() => {
    // Phones held upright get the tall scene, so the panels stay big enough to grab.
    const tall = window.innerWidth < 700 && window.innerHeight > window.innerWidth * 1.2;
    const sim = new SolarSim(tall ? TALL : WIDE);
    return {
      sim, parts: Array.from({ length: POOL }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, s: 1, rot: 0, vr: 0, white: false })),
      reveal: 0, via: [], flash: sim.panels.map(() => 0), shake: [0, 0, 0], wrongT: 0, wrongHouse: 0, note: '',
      spin: sim.panels.map(() => 0), sel: 0, glow: 0, endT: 0, dim: 0,
    };
  });
  const sim = sc.sim, pz = sim.puzzle, L = sim.layout;
  const [over, setOver] = useState<null | 'won' | 'lost'>(null);
  const [status, setStatus] = useState('');
  const [lit, setLit] = useState(0);
  const started = useRef(performance.now());
  const reported = useRef(false);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const paint = useRef<Paint | null>(null);
  const fit = useRef({ k: 1, ox: 0, oy: 0, dpr: 1, W: 1, H: 1 });

  useEffect(() => {
    sim.ev.change = () => { setOver(sim.over); setLit(sim.lit); };
    sim.ev.win = () => {
      setStatus(`The ${pz.colour} house is lit! Solved.`);
      const b = houseBox(L, pz.target);
      for (let n = 0; n < 70; n++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 260 + Math.random() * 380;
        emit(sc, (b.x0 + b.x1) / 2 + (Math.random() - 0.5) * 120, b.y0 + 40 + Math.random() * 60, Math.cos(a) * v, Math.sin(a) * v, 1.6 + Math.random() * 1.2, 4 + Math.random() * 6, n % 3 === 0);
      }
    };
    sim.ev.skipped = (missing) => {
      sc.shake[pz.target] = 0.6; sc.wrongT = 1.8; sc.wrongHouse = pz.target; sc.note = 'Use every panel';
      setStatus(`Right house — but the light skipped ${missing} panel${missing > 1 ? 's' : ''}. It has to pass through every panel.`);
    };
    sim.ev.wrong = (i) => { sc.shake[i] = 1; sc.wrongT = 1.6; sc.wrongHouse = i; sc.note = 'Wrong colour'; setStatus(`That's the ${pz.houses[i]} house — the light is ${pz.colour}.`); };
    sim.ev.connect = (i) => { sc.flash[i] = 1; };
    return () => { sim.ev = {}; };
  }, [sim, sc, pz, L]);

  // Canvas follows its box and the screen's pixel density.
  useEffect(() => {
    const el = wrap.current, cv = canvas.current;
    if (!el || !cv) return;
    const ctx = cv.getContext('2d');
    if (ctx) paint.current = makePaint(ctx, pz.colour, pz.houses);
    const resize = () => {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      const k = Math.min(r.width / L.w, r.height / L.h);
      fit.current = { k, ox: (r.width - L.w * k) / 2, oy: (r.height - L.h * k) / 2, dpr, W: r.width, H: r.height };
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pz, L]);

  /* ---------- input ---------- */
  const grab = useRef<null | { i: number; id: number; handle: boolean; x0: number; y0: number; moved: boolean; at: number; last: number; acc: number; t0: number; vel: number; held: number; prevT: number }>(null);
  const toWorld = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect(), f = fit.current;
    return { x: (e.clientX - r.left - f.ox) / f.k, y: (e.clientY - r.top - f.oy) / f.k };
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (sim.over || grab.current) return;
    const w = toWorld(e);
    let i = -1, handle = false, best = Infinity;
    sim.panels.forEach((p, n) => { const h = handleAt(p), d = Math.hypot(w.x - h.x, w.y - h.y); if (d < Math.max(HANDLE.r * 1.5, 26 / fit.current.k) && d < best) { best = d; i = n; handle = true; } });
    if (i < 0) sim.panels.forEach((p, n) => { const d = Math.hypot(w.x - p.x, w.y - (p.y + PANEL_DEPTH * 0.3)); if (d < Math.max(GRAB_R, 34 / fit.current.k) && d < best) { best = d; i = n; } });
    if (i < 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    sc.sel = i;
    const p = sim.panels[i];
    grab.current = { i, id: e.pointerId, handle, x0: w.x, y0: w.y, moved: false, at: performance.now(), last: Math.atan2(w.y - p.y, w.x - p.x), acc: 0, t0: p.target, vel: 0, held: 0, prevT: performance.now() };
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId || sim.over) return;
    const w = toWorld(e), p = sim.panels[g.i];
    if (!g.moved && Math.hypot(w.x - g.x0, w.y - g.y0) < 9) return;
    g.moved = true;
    // turn with the pointer around the panel's pivot (unwrapped, so you can keep circling)
    const a = Math.atan2(w.y - p.y, w.x - p.x);
    let d = a - g.last;
    if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
    g.last = a; g.acc += d;
    const now = performance.now(), dt = Math.max(1, now - g.prevT) / 1000;
    g.vel = g.vel * 0.6 + ((d * 180) / Math.PI / dt) * 0.4; g.prevT = now;
    sc.spin[g.i] += d;
    sim.drag(g.i, g.t0 + (g.acc * 180) / Math.PI);
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = grab.current;
    if (!g || g.id !== e.pointerId) return;
    grab.current = null;
    if (g.moved) { sim.release(g.i, performance.now() - g.prevT < 80 ? g.vel : 0); return; }
    if (g.handle && g.held === 0) { sim.turn(g.i, 1); sc.spin[g.i] += 0.6; }
    else if (g.handle) sim.release(g.i, 0);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey || sim.over) return;
      const n = Number(e.key);
      if (n >= 1 && n <= sim.panels.length) { e.preventDefault(); sc.sel = n - 1; return; }
      const k = e.key.toLowerCase();
      const steps = e.shiftKey ? 3 : 1;
      if (k === 'arrowleft' || k === 'a' || k === 'q') { e.preventDefault(); sim.turn(sc.sel, -steps); sc.spin[sc.sel] -= 0.5; }
      else if (k === 'arrowright' || k === 'd' || k === 'e') { e.preventDefault(); sim.turn(sc.sel, steps); sc.spin[sc.sel] += 0.5; }
      else if (k === 'arrowup' || k === 'w') { e.preventDefault(); sc.sel = (sc.sel + sim.panels.length - 1) % sim.panels.length; }
      else if (k === 'arrowdown' || k === 's') { e.preventDefault(); sc.sel = (sc.sel + 1) % sim.panels.length; }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sim, sc]);

  /* ---------- the frame loop ---------- */
  useLoop((dt) => {
    const g = grab.current;
    // holding a handle keeps it turning, one 5° step at a time
    if (g && g.handle && !g.moved && performance.now() - g.at > 380 && !sim.over) {
      g.held += dt;
      const steps = Math.floor(g.held * 18);
      const goal = Math.round(g.t0 / SNAP) * SNAP + steps * SNAP;
      sim.drag(g.i, goal);
      sc.spin[g.i] += dt * 6;
    }
    sim.update(dt);
    // light travels outward; when the chain changes it re-runs from where the paths part
    const b = sim.beam;
    let same = 0;
    while (same < b.via.length && same < sc.via.length && b.via[same] === sc.via[same]) same++;
    if (same < sc.via.length || same < b.via.length) sc.reveal = Math.min(sc.reveal, b.len[Math.max(0, same - 1)] ?? 0);
    sc.via = b.via.slice();
    sc.reveal = Math.min(sc.reveal + dt * 2600, b.len[b.len.length - 1] + 1);
    for (let i = 0; i < sc.flash.length; i++) sc.flash[i] = Math.max(0, sc.flash[i] - dt * 1.8);
    for (let i = 0; i < 3; i++) sc.shake[i] = Math.max(0, sc.shake[i] - dt * 1.7);
    sc.wrongT = Math.max(0, sc.wrongT - dt);
    if (sim.over) sc.endT += dt;
    if (sim.over === 'won') sc.glow = Math.min(1, sc.glow + dt * 1.8);
    if (sim.over === 'lost') sc.dim = Math.min(1, sc.dim + dt * 1.5);
    for (const p of sc.parts) {
      if (!p.on) continue;
      p.life -= dt; if (p.life <= 0) { p.on = false; continue; }
      p.vy += 520 * dt; p.vx *= 1 - dt * 0.8; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    if (sim.over === 'won' && Math.random() < dt * 14) {
      const bx = L.houseX[pz.target];
      emit(sc, bx + (Math.random() - 0.5) * 200, L.houseBase - L.houseW * 0.77 - Math.random() * 60, (Math.random() - 0.5) * 60, -40 - Math.random() * 80, 1.4, 3 + Math.random() * 3, Math.random() < 0.5);
    }
    // report once, after the moment has played out
    if (sim.over && !reported.current && sc.endT > (sim.over === 'won' ? WIN_HOLD : LOSE_HOLD)) {
      reported.current = true;
      const used = (performance.now() - started.current) / 1000;
      if (sim.over === 'won') finishRef.current(true, used <= 45 ? 10 : used <= 70 ? 5 : 0);
      else finishRef.current(false);
    }
    const cv = canvas.current, pa = paint.current;
    const ctx = cv?.getContext('2d');
    if (ctx && pa) { const f = fit.current; draw(ctx, sc, pa, f.k, f.ox, f.oy, f.dpr, f.W, f.H); }
  });

  const onTimeUp = () => { if (!done.current && sim.timeUp()) setStatus('Out of time — the light never reached the house.'); };
  const t = TINT[pz.colour];
  return (
    <div className={`mg mg--solar ${over === 'won' ? 'is-won' : ''}`}>
      <div className="mg__stats">
        <span className="solar__chip">
          <i style={{ background: t.base, boxShadow: `0 0 10px ${t.base}` }} aria-hidden />
          {NAME[pz.colour]} light → {pz.colour} house
        </span>
        <span className={lit === sim.panels.length ? 'solar__lit is-all' : 'solar__lit'}>☀️ {lit}/{sim.panels.length} panels lit</span>
        <span className="solar__keys">Drag or tap ⟳ · keys 1–{sim.panels.length}, ← →</span>
      </div>
      <SolarTimer running={!over} onEnd={onTimeUp} />
      <p className="solar__hint">Rotate the panels to guide the light through every panel to the house with the same colour</p>
      <div className="solar__field" ref={wrap}>
        <canvas
          ref={canvas}
          className="solar__canvas"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          role="application"
          aria-label={`A ${pz.colour} light, ${sim.panels.length} solar panels and three houses. Press 1 to ${sim.panels.length} to pick a panel, left and right arrows to turn it 5 degrees (hold Shift for 15).`}
        />
        {over && <div className={`solar__banner ${over === 'won' ? '' : 'is-lost'}`} role="status">{over === 'won' ? `The ${pz.colour} house is lit! ☀️` : 'Out of time'}</div>}
      </div>
      <p className="sr-only" aria-live="polite">{status}</p>
    </div>
  );
}
