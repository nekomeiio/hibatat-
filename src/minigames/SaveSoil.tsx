import { memo, useEffect, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { BackdropFade, isTyping, useLoop, useOnce } from './kit';
import { useCountdown } from './useCountdown';
import {
  DESERT_LIMIT, DRIP_COST, GOAL, GOAL_TILES, N, STAGE_NAMES, TILES, TIME, TOOLS, TOOL_IDS,
  SoilSim, isExposed, isProtected, isRestored, plantsHold, stageOf, type ToolId,
} from './soilSim';

const ART = '/games/africa/soil';

/* ---------- the field (logical canvas pixels; the canvas is fitted to its box) ---------- */
/**
 * The farm is the mock-up's bordered 4×4 field, seen in perspective. A homography maps field coordinates
 * (u, v in 0..4: column, row) onto the field art, so every plot, crack, plant and tank lands inside its plot.
 */
const LW = 1200, LH = 560;
const BY = 56;                                  // room above the field for the tanks and terraces
const CORNERS: [number, number][] = [[252, 45], [946, 45], [1120, 442], [82, 442]];
function solveHomography(dst: [number, number][]) {
  // u,v corners (0,0) (4,0) (4,4) (0,4) -> dst; 8 unknowns, Gaussian elimination.
  const src = [[0, 0], [4, 0], [4, 4], [0, 4]];
  const A: number[][] = [];
  src.forEach(([x, y], k) => {
    const [u, v] = dst[k];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((row, i) => row[8] / row[i]);
}
const HG = solveHomography(CORNERS);
/** Field coordinates (u, v) → canvas. */
function proj(u: number, v: number, out: { x: number; y: number }) {
  const w = HG[6] * u + HG[7] * v + 1;
  out.x = (HG[0] * u + HG[1] * v + HG[2]) / w;
  out.y = (HG[3] * u + HG[4] * v + HG[5]) / w + BY;
  return out;
}
/** Canvas → field coordinates (the inverse mapping, for picking a plot). */
function unproj(x: number, y: number) {
  const [a, b, c, d, e, f, g, h] = HG, Y = y - BY;
  // Solve [a-gX, b-hX; d-gY, e-hY] [u v] = [X-c, Y-f]
  const m11 = a - g * x, m12 = b - h * x, m21 = d - g * Y, m22 = e - h * Y, r1 = x - c, r2 = Y - f;
  const det = m11 * m22 - m12 * m21;
  return { u: (r1 * m22 - m12 * r2) / det, v: (m11 * r2 - r1 * m21) / det };
}
const pt = { x: 0, y: 0 };
const cellOf = (i: number) => ({ c: i % N, r: Math.floor(i / N) });
/** A plot's centre, width and depth on screen. */
const CELL = Array.from({ length: TILES }, (_, i) => {
  const { c, r } = cellOf(i);
  const ctr = proj(c + 0.5, r + 0.5, { x: 0, y: 0 });
  const w = proj(c + 1, r + 0.5, { x: 0, y: 0 }).x - proj(c, r + 0.5, { x: 0, y: 0 }).x;
  const h = proj(c + 0.5, r + 1, { x: 0, y: 0 }).y - proj(c + 0.5, r, { x: 0, y: 0 }).y;
  return { x: ctr.x, y: ctr.y, w, h, bottom: proj(c + 0.5, r + 1, { x: 0, y: 0 }).y };
});
const FRONT_W = CELL[TILES - 2].w;            // sprites are sized against a front-row plot
const tileX = (i: number) => CELL[i].x;
const tileY = (i: number) => CELL[i].y;
function quadPath(i: number, ins: number) {
  const { c, r } = cellOf(i), p = new Path2D();
  proj(c + ins, r + ins, pt); p.moveTo(pt.x, pt.y);
  proj(c + 1 - ins, r + ins, pt); p.lineTo(pt.x, pt.y);
  proj(c + 1 - ins, r + 1 - ins, pt); p.lineTo(pt.x, pt.y);
  proj(c + ins, r + 1 - ins, pt); p.lineTo(pt.x, pt.y);
  p.closePath();
  return p;
}
/** Each plot's bounding box (for drawing just its part of a soil layer). */
const BOX = Array.from({ length: TILES }, (_, i) => {
  const { c, r } = cellOf(i);
  const a = proj(c, r, { x: 0, y: 0 }), b = proj(c + 1, r, { x: 0, y: 0 }), d = proj(c, r + 1, { x: 0, y: 0 }), e = proj(c + 1, r + 1, { x: 0, y: 0 });
  const x0 = Math.floor(Math.min(a.x, d.x)) - 1, x1 = Math.ceil(Math.max(b.x, e.x)) + 1;
  return { x: x0, y: Math.floor(a.y) - 1, w: x1 - x0, h: Math.ceil(d.y - a.y) + 2 };
});

/* ---------- per-plot view state: everything the eye sees eases toward the simulation ---------- */
interface View {
  shown: number; green: number; wet: number;
  mulch: number; terrace: number; plant: number; tank: number;
  shake: number; ring: number; drip: number; dig: number; pop: number;
  flakes: Float32Array;   // mulch flakes: u, v, size, colour index, angle (5 per flake)
}
const FLAKES = 60;
const FLAKE_COL = ['#c9822f', '#a86424', '#e0a645', '#8a5220', '#d7b25a', '#b5732b'];
function makeView(rnd: () => number): View {
  const f = new Float32Array(FLAKES * 5);
  for (let k = 0; k < FLAKES; k++) f.set([0.07 + rnd() * 0.86, 0.08 + rnd() * 0.84, 7 + rnd() * 7, Math.floor(rnd() * FLAKE_COL.length), rnd() * Math.PI], k * 5);
  return { shown: 1, green: 0, wet: 0, mulch: 0, terrace: 0, plant: 0, tank: 0, shake: 0, ring: 0, drip: 0, dig: 0, pop: 0, flakes: f };
}
/** Where the six plants of a planted plot grow: two neat rows of three. */
const SPROUTS: [number, number][] = [[0.22, 0.36], [0.5, 0.36], [0.78, 0.36], [0.22, 0.76], [0.5, 0.76], [0.78, 0.76]];

/* ---------- pooled particles ---------- */
const enum P { Dust, Drop, Leaf, Splash }
interface Part { on: boolean; k: P; x: number; y: number; vx: number; vy: number; life: number; max: number; s: number; rot: number }
const POOL = 420;
interface Streak { x: number; y: number; v: number; len: number }

interface Paint { field: HTMLImageElement; soil: HTMLImageElement[]; grass: HTMLImageElement; terrace: HTMLImageElement; tool: Record<ToolId, HTMLImageElement>; shovel: HTMLImageElement; quad: Path2D[]; rim: Path2D[] }
const img = (n: string) => { const i = new Image(); i.src = `${ART}/${n}.webp`; return i; };
function makePaint(): Paint {
  return {
    field: img('field'),
    soil: [new Image(), ...[1, 2, 3, 4, 5, 6].map((s) => img(`soil-${s}`))],
    grass: img('soil-grass'),
    terrace: img('terrace'),
    tool: { mulch: img('tool-mulch'), drip: img('tool-drip'), tank: img('tool-tank'), plant: img('tool-plant'), terrace: img('tool-terrace') },
    shovel: img('shovel'),
    quad: Array.from({ length: TILES }, (_, i) => quadPath(i, 0.012)),
    rim: Array.from({ length: TILES }, (_, i) => quadPath(i, 0.03)),
  };
}
const ready = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;

/* ---------- the renderer ---------- */
interface Scene {
  sim: SoilSim; views: View[]; parts: Part[]; streaks: Streak[];
  sel: number; time: number; endT: number; rain: number; wind: number;
}

/** A plot's ground: its soil stage (cross-faded), wetness, grass, slope marks and mulch, clipped to the plot. */
function drawGround(ctx: CanvasRenderingContext2D, sc: Scene, pa: Paint, i: number) {
  const t = sc.sim.tiles[i], v = sc.views[i], b = BOX[i], { c, r } = cellOf(i);
  ctx.save();
  if (v.shake > 0) ctx.translate(Math.sin(v.shake * 60) * v.shake * 16, 0);
  ctx.clip(pa.quad[i]);
  const layer = (im: HTMLImageElement, a: number) => {
    if (a <= 0.01 || !ready(im)) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(im, b.x, b.y - BY, b.w, b.h, b.x, b.y, b.w, b.h);
  };
  const lo = Math.max(1, Math.min(6, Math.floor(v.shown))), hi = Math.min(6, lo + 1);
  layer(pa.soil[lo], 1);
  if (hi !== lo) layer(pa.soil[hi], v.shown - lo);
  ctx.globalAlpha = 1;
  if (v.wet > 0.02) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgba(120, 82, 60, ${v.wet})`;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.globalCompositeOperation = 'source-over';
  }
  layer(pa.grass, v.green);
  ctx.globalAlpha = 1;
  // A bare slope: chevrons pointing downhill, toward you.
  if (t.sloped && v.terrace < 0.3) {
    ctx.strokeStyle = 'rgba(70, 34, 14, 0.42)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const vv of [0.28, 0.52, 0.76]) {
      proj(c + 0.36, r + vv - 0.08, pt); ctx.moveTo(pt.x, pt.y);
      proj(c + 0.5, r + vv + 0.04, pt); ctx.lineTo(pt.x, pt.y);
      proj(c + 0.64, r + vv - 0.08, pt); ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
  }
  // Mulch spreads out from the middle of the plot.
  if (v.mulch > 0 && v.terrace < 0.5) {
    const f = v.flakes, reach = v.mulch * 0.95, sz = CELL[i].w / FRONT_W;
    for (let k = 0; k < FLAKES; k++) {
      const u = f[k * 5], w = f[k * 5 + 1];
      if (Math.abs(u - 0.5) + Math.abs(w - 0.5) > reach) continue;
      proj(c + u, r + w, pt);
      const s = f[k * 5 + 2] * sz * 1.2, a = f[k * 5 + 4];
      ctx.fillStyle = FLAKE_COL[f[k * 5 + 3]];
      ctx.beginPath();
      ctx.moveTo(pt.x + Math.cos(a) * s, pt.y + Math.sin(a) * s * 0.5);
      ctx.lineTo(pt.x + Math.cos(a + 1.9) * s * 0.45, pt.y + Math.sin(a + 1.9) * s * 0.28);
      ctx.lineTo(pt.x - Math.cos(a) * s, pt.y - Math.sin(a) * s * 0.5);
      ctx.lineTo(pt.x + Math.cos(a - 1.4) * s * 0.45, pt.y + Math.sin(a - 1.4) * s * 0.28);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  // Counted toward the goal: a soft green rim. A ring when a tool lands. Selected: bright and pulsing.
  if (isRestored(t)) { ctx.strokeStyle = 'rgba(170, 255, 120, 0.6)'; ctx.lineWidth = 3; ctx.stroke(pa.rim[i]); }
  if (v.ring > 0) {
    ctx.save(); const s = 1 + (1 - v.ring) * 0.25, C = CELL[i];
    ctx.translate(C.x, C.y); ctx.scale(s, s); ctx.translate(-C.x, -C.y);
    ctx.strokeStyle = `rgba(255, 255, 255, ${v.ring})`; ctx.lineWidth = 4 / s; ctx.stroke(pa.rim[i]); ctx.restore();
  }
  if (sc.sel === i) { ctx.strokeStyle = `rgba(255, 226, 90, ${0.75 + Math.sin(sc.time * 6) * 0.25})`; ctx.lineWidth = 4.5; ctx.stroke(pa.rim[i]); }
}

/** What stands on a plot: terraces, plants (with roots), the tank, and tools at work. */
function drawObjects(ctx: CanvasRenderingContext2D, sc: Scene, pa: Paint, i: number) {
  const sim = sc.sim, t = sim.tiles[i], v = sc.views[i], C = CELL[i], { c, r } = cellOf(i), k = C.w / FRONT_W;
  const sprite = (im: HTMLImageElement, x: number, bottom: number, w: number, rot = 0) => {
    if (!ready(im) || w <= 0) return;
    const h = w * im.naturalHeight / im.naturalWidth;
    if (rot) { ctx.save(); ctx.translate(x, bottom); ctx.rotate(rot); ctx.drawImage(im, -w / 2, -h, w, h); ctx.restore(); }
    else ctx.drawImage(im, x - w / 2, bottom - h, w, h);
  };

  // Terraces: steps cut into the slope, built up from the bottom while the shovel digs.
  if (v.terrace > 0 && ready(pa.terrace)) {
    const im = pa.terrace, w = C.w * 1.04, h = w * im.naturalHeight / im.naturalWidth, bottom = C.bottom + 6 * k;
    const p = Math.min(1, v.terrace), shown = h * (Math.ceil(p * 4) / 4) * (0.85 + 0.15 * Math.min(1, (p * 4) % 1 + (p >= 1 ? 1 : 0)));
    ctx.save(); ctx.beginPath(); ctx.rect(C.x - w, bottom - shown, w * 2, shown + 4); ctx.clip();
    ctx.drawImage(im, C.x - w / 2, bottom - h, w, h); ctx.restore();
  }
  // Plants: two neat rows of seedlings growing into small plants; their roots spread through the soil first.
  if ((t.plant >= 0 || sim.over === 'won') && v.plant > 0.02 && v.terrace <= 0) {
    const g = v.plant, sway = Math.sin(sc.time * 2.1 + i) * 0.05 * (1 + sc.wind * 2);
    ctx.strokeStyle = `rgba(246, 226, 180, ${0.85 - g * 0.45})`; ctx.lineWidth = 1.6 * k; ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [u, w] of SPROUTS) {
      proj(c + u, r + w, pt);
      const L = (5 + 14 * g) * k;
      for (const dir of [-1, 0, 1]) { ctx.moveTo(pt.x, pt.y); ctx.lineTo(pt.x + dir * L * 0.9, pt.y + L * 0.35 + Math.abs(dir) * 2); }
    }
    ctx.stroke();
    for (const [u, w] of SPROUTS) {
      proj(c + u, r + w, pt);
      sprite(pa.tool.plant, pt.x, pt.y + 3 * k, C.w * (0.12 + 0.18 * g) * (1 + v.pop * 0.25), sway);
    }
  }
  // The rainwater tank stands in the back corner, with a gauge showing how much it holds.
  if (t.tank && v.tank > 0 && ready(pa.tool.tank)) {
    const im = pa.tool.tank, w = C.w * 0.3 * Math.min(1, v.tank) * (1 + v.pop * 0.12), h = w * im.naturalHeight / im.naturalWidth;
    proj(c + 0.8, r + 0.42, pt);
    const x = pt.x, y = pt.y;
    ctx.drawImage(im, x - w / 2, y - h, w, h);
    const lvl = Math.min(1, sim.water / sim.waterCap);
    const gx = x - w * 0.24, gy = y - h * 0.78, gw = w * 0.13, gh = h * 0.6;
    ctx.fillStyle = 'rgba(16, 32, 64, 0.75)'; ctx.fillRect(gx, gy, gw, gh);
    ctx.fillStyle = '#7fe3ff'; ctx.fillRect(gx + 1.5, gy + gh - (gh - 3) * lvl - 1.5, gw - 3, (gh - 3) * lvl);
    if (sc.rain > 0.3 && lvl < 1) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(gx + 1.5, gy + gh - (gh - 3) * lvl - 1.5 + Math.sin(sc.time * 9) * 1.2, gw - 3, 1.5); }
  }
  // Drip line laid across the plot while it waters.
  if (v.drip > 0) { ctx.globalAlpha = Math.min(1, v.drip * 2.5); proj(c + 0.5, r + 0.5, pt); sprite(pa.tool.drip, pt.x, pt.y + 6 * k, C.w * 0.6); ctx.globalAlpha = 1; }
  // Digging a terrace.
  if (v.dig > 0) {
    const bob = Math.abs(Math.sin(v.dig * 9)) * 14 * k;
    ctx.globalAlpha = Math.min(1, v.dig * 3);
    sprite(pa.shovel, C.x + C.w * 0.3, C.y - bob, C.w * 0.3, -0.5 + Math.sin(v.dig * 9) * 0.15);
    ctx.globalAlpha = 1;
  }
}

function draw(ctx: CanvasRenderingContext2D, sc: Scene, pa: Paint, k: number, ox: number, oy: number, dpr: number, W: number, H: number) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
  if (ready(pa.field)) ctx.drawImage(pa.field, 0, BY, LW, LH - BY);
  for (let i = 0; i < TILES; i++) drawGround(ctx, sc, pa, i);
  for (let i = 0; i < TILES; i++) drawObjects(ctx, sc, pa, i);   // row by row, back to front

  for (const p of sc.parts) {
    if (!p.on) continue;
    const a = Math.min(1, p.life / (p.max * 0.4));
    ctx.globalAlpha = a;
    if (p.k === P.Dust) {
      ctx.fillStyle = '#d9b77a';
      ctx.beginPath(); ctx.moveTo(p.x, p.y - p.s); ctx.lineTo(p.x + p.s, p.y + p.s * 0.6); ctx.lineTo(p.x - p.s, p.y + p.s * 0.5); ctx.closePath(); ctx.fill();
    } else if (p.k === P.Drop) {
      ctx.fillStyle = '#5fc8ff';
      ctx.beginPath(); ctx.moveTo(p.x, p.y - p.s * 1.6); ctx.lineTo(p.x + p.s, p.y); ctx.lineTo(p.x, p.y + p.s * 0.8); ctx.lineTo(p.x - p.s, p.y); ctx.closePath(); ctx.fill();
    } else if (p.k === P.Splash) {
      ctx.strokeStyle = '#bfeaff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.s * (1.6 - a), p.s * 0.5 * (1.6 - a), 0, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.fillStyle = '#6fbf3a';
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.beginPath(); ctx.moveTo(-p.s, 0); ctx.quadraticCurveTo(0, -p.s * 0.8, p.s, 0); ctx.quadraticCurveTo(0, p.s * 0.8, -p.s, 0); ctx.fill();
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
  if (sc.rain > 0.02) {
    ctx.strokeStyle = `rgba(210, 236, 255, ${0.55 * sc.rain})`; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const s of sc.streaks) { ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.len * 0.18, s.y + s.len); }
    ctx.stroke();
  }
}

/* ---------- small HUD pieces ---------- */
const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Its own component: the countdown ticks ten times a second without re-rendering the game around it. */
const SoilTimer = memo(function SoilTimer({ running, onEnd }: { running: boolean; onEnd: () => void }) {
  const left = useCountdown(TIME, onEnd, running);
  return (
    <div className={`soil__plank soil__plank--timer ${left < 15 ? 'is-low' : ''}`} role="timer" aria-label={`${Math.ceil(left)} seconds left`}>
      <img src={`${ART}/plank-timer.webp`} alt="" draggable={false} />
      <b>{fmt(Math.ceil(left))}</b>
    </div>
  );
});

const WEATHER = {
  dry: { icon: '☀️', label: 'Dry weather', tip: 'Soil is drying out' },
  wind: { icon: '💨', label: 'Wind', tip: 'Wind is blowing dry soil away!' },
  rain: { icon: '🌧️', label: 'Rain', tip: 'Rain is soaking the soil and filling the tanks' },
} as const;

/**
 * Save the Soil (Africa): restore damaged farmland with mulch, drip irrigation, rainwater tanks,
 * plants and terraces, through dry spells, wind and rain. Restore and protect 70% of it in time.
 */
export function SaveSoil({ onFinish, onLeave }: GameProps) {
  const { finish, done } = useOnce(onFinish);
  const finishRef = useRef(finish);           // stable across renders, so the end delay isn't restarted
  finishRef.current = finish;
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const paint = useRef<Paint | null>(null);
  const fit = useRef({ k: 1, ox: 0, oy: 0, dpr: 1, W: 0, H: 0 });
  const [tool, setTool] = useState<ToolId | null>(null);
  const toolRef = useRef<ToolId | null>(null);
  toolRef.current = tool;
  const [sel, setSel] = useState(5);
  const [hud, setHud] = useState({
    restored: 0, deserts: 0, water: 30, cap: 60, weather: 'dry' as 'dry' | 'wind' | 'rain',
    warn: null as null | { kind: 'wind' | 'rain'; in: number }, supply: { mulch: 0, drip: 0, tank: 0, plant: 0, terrace: 0 } as Record<ToolId, number>,
  });
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const [outcome, setOutcome] = useState<null | 'won' | 'desert' | 'time'>(null);
  const [confirmHome, setConfirmHome] = useState(false);

  const scene = useRef<Scene | null>(null);
  if (!scene.current) {
    const sim = new SoilSim({
      change: () => {
        const s = scene.current?.sim;
        if (!s) return;                       // still being built (reset() reports before the scene exists)
        const w = s.warning();
        setHud({
          restored: s.restored(), deserts: s.deserts(), water: Math.floor(s.water), cap: s.waterCap, weather: s.weather(),
          warn: w ? { kind: w.kind, in: Math.ceil(w.in) } : null, supply: { ...s.supply },
        });
      },
      win: () => setOutcome('won'),
      lose: (why) => setOutcome((o) => o ?? why),
    });
    let seed = 1;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    scene.current = {
      sim, views: Array.from({ length: TILES }, () => makeView(r)),
      parts: Array.from({ length: POOL }, () => ({ on: false, k: P.Dust, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, s: 1, rot: 0 })),
      streaks: Array.from({ length: 110 }, () => ({ x: Math.random() * (LW + 200), y: Math.random() * LH, v: 700 + Math.random() * 300, len: 14 + Math.random() * 14 })),
      sel: 5, time: 0, endT: 0, rain: 0, wind: 0,
    };
    for (let i = 0; i < TILES; i++) scene.current.views[i].shown = stageOf(sim.tiles[i]);
  }
  const sc = scene.current;
  sc.sel = sel;
  useEffect(() => { sc.sim.ev.change?.(); }, [sc]);   // fill the HUD from the fresh farm

  // The end: play the restoration (or the dust storm), then report. Once.
  useEffect(() => {
    if (!outcome) return;
    const id = setTimeout(() => {
      if (outcome === 'won') finishRef.current(true, sc.sim.everDesert === 0 ? 10 : 0);
      else finishRef.current(false);
    }, outcome === 'won' ? 3200 : 2600);
    return () => clearTimeout(id);
  }, [outcome, sc]);

  const onTimeUp = useRef(() => { if (!done.current) sc.sim.timeUp(); }).current;

  // Fit the canvas to its box and the screen's pixel density.
  useEffect(() => {
    const el = wrap.current, cv = canvas.current;
    if (!el || !cv) return;
    if (!paint.current) paint.current = makePaint();
    const resize = () => {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      const k = Math.min(r.width / LW, r.height / LH);
      fit.current = { k, ox: (r.width - LW * k) / 2, oy: (r.height - LH * k) / 2, dpr, W: r.width, H: r.height };
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const emit = (k: P, x: number, y: number, vx: number, vy: number, life: number, s: number) => {
    for (const p of sc.parts) {
      if (p.on) continue;
      p.on = true; p.k = k; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.max = life; p.s = s; p.rot = Math.random() * 6;
      return;
    }
  };

  useLoop((dt) => {
    const sim = sc.sim;
    sim.update(dt);
    sc.time += dt;
    if (sim.over) sc.endT += dt;
    const w = sim.over ? 'dry' : sim.weather();
    sc.rain += ((w === 'rain' ? 1 : 0) - sc.rain) * Math.min(1, dt * 2.5);
    sc.wind += ((w === 'wind' ? 1 : 0) - sc.wind) * Math.min(1, dt * 2.5);

    // What the tools did, from the simulation.
    for (const f of sim.fx) {
      const v = sc.views[f.tile];
      if (f.kind === 'reject') { v.shake = 0.35; setToast({ text: f.reason, id: Math.random() }); continue; }
      v.ring = 1; v.pop = 1;
      const x = tileX(f.tile), y = tileY(f.tile);
      if (f.tool === 'drip') { v.drip = 1.6; }
      if (f.tool === 'terrace') v.dig = 1.1;
      if (f.tool === 'plant') for (let k = 0; k < 8; k++) emit(P.Leaf, x + (Math.random() - 0.5) * 60, y - 10, (Math.random() - 0.5) * 120, -120 - Math.random() * 80, 1, 5);
      if (f.tool === 'mulch') for (let k = 0; k < 10; k++) emit(P.Dust, x + (Math.random() - 0.5) * 50, y - 6, (Math.random() - 0.5) * 140, -60 - Math.random() * 60, 0.6, 3);
    }
    sim.fx.length = 0;

    const won = sim.over === 'won', lost = sim.over === 'lost';
    for (let i = 0; i < TILES; i++) {
      const t = sim.tiles[i], v = sc.views[i], x = tileX(i), y = tileY(i);
      const delay = (Math.abs((i % N) - 1.5) + Math.abs(Math.floor(i / N) - 1.5)) * 0.18;
      const target = lost && sc.endT > delay ? 6 : stageOf(t);
      v.shown += Math.sign(target - v.shown) * Math.min(Math.abs(target - v.shown), dt * 1.4);
      const gTarget = won && sc.endT > delay ? 1 : stageOf(t) === 1 ? Math.min(1, (t.h - 0.7) / 0.25) * (isProtected(t) ? 1 : 0.6) : 0;
      v.green += (gTarget - v.green) * Math.min(1, dt * 1.5);
      v.wet += ((Math.max(0, (t.m - 0.5) * 0.7) + sc.rain * 0.18) - v.wet) * Math.min(1, dt * 3);
      v.mulch = t.mulch ? Math.min(1, v.mulch + dt * 1.6) : 0;
      v.terrace = t.terrace ? Math.min(1, v.terrace + dt * 0.9) : 0;
      v.tank = t.tank ? Math.min(1, v.tank + dt * 3) : 0;
      const plantTarget = won && sc.endT > delay ? 1 : Math.max(0, t.plant);
      v.plant += (plantTarget - v.plant) * Math.min(1, dt * 3);
      v.shake = Math.max(0, v.shake - dt); v.ring = Math.max(0, v.ring - dt * 1.8); v.pop = Math.max(0, v.pop - dt * 2.2);
      v.dig = Math.max(0, v.dig - dt);
      if (v.drip > 0) {
        v.drip = Math.max(0, v.drip - dt);
        if (Math.random() < dt * 30) emit(P.Drop, x + (Math.random() - 0.5) * CELL[i].w * 0.5, y - 2, 0, 30, 0.3, 3);
      }
      // Wind lifts dust off bare, dry soil; eroded land sheds it even when calm.
      const exposedDry = isExposed(t) && t.m < 0.42;
      const rate = (w === 'wind' && exposedDry ? 16 : 0) + (stageOf(t) >= 5 && !won ? 2 : 0) + (lost ? 14 : 0);
      if (rate && Math.random() < dt * rate) emit(P.Dust, x + (Math.random() - 0.5) * CELL[i].w * 0.8, y + (Math.random() - 0.5) * CELL[i].h * 0.7, 120 + Math.random() * 140 + (lost ? 80 : 0), -30 - Math.random() * 40, 1.3, 2 + Math.random() * 3);
      if (sc.rain > 0.5 && Math.random() < dt * 3) emit(P.Splash, x + (Math.random() - 0.5) * CELL[i].w * 0.8, y + (Math.random() - 0.5) * CELL[i].h * 0.8, 0, 0, 0.45, 5);
      if (won && sc.endT > delay && sc.endT < delay + 0.1) for (let k = 0; k < 6; k++) emit(P.Leaf, x, y - 20, (Math.random() - 0.5) * 160, -160 - Math.random() * 120, 1.4, 5 + Math.random() * 3);
    }
    for (const p of sc.parts) {
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) { p.on = false; continue; }
      if (p.k === P.Leaf) { p.vy += 380 * dt; p.vx *= 1 - dt; p.rot += dt * 5; }
      else if (p.k === P.Drop) p.vy += 900 * dt;
      else if (p.k === P.Dust) { p.vy -= 8 * dt; p.vx *= 1 - dt * 0.3; }
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    if (sc.rain > 0.02) for (const s of sc.streaks) { s.y += s.v * dt; s.x -= s.v * 0.18 * dt; if (s.y > LH) { s.y = -30; s.x = Math.random() * (LW + 200); } }

    const cv = canvas.current, pa = paint.current, F = fit.current;
    const ctx = cv?.getContext('2d');
    if (ctx && pa) draw(ctx, sc, pa, F.k, F.ox, F.oy, F.dpr, F.W, F.H);
  });

  // Toasts fade on their own.
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(id);
  }, [toast]);

  /** Tap a tile: with a tool in hand, use it there; either way the tile becomes the selected one. */
  const applyAt = (i: number) => {
    setSel(i);
    const t = toolRef.current;
    if (t && !sc.sim.over) sc.sim.apply(t, i);
  };

  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), F = fit.current;
    const lx = (e.clientX - r.left - F.ox) / F.k, ly = (e.clientY - r.top - F.oy) / F.k;
    // Undo the perspective to find the plot under the finger.
    const { u, v } = unproj(lx, ly);
    if (u >= 0 && u < N && v >= 0 && v < N) applyAt(Math.floor(v) * N + Math.floor(u));
  };

  // Keyboard: 1–5 pick a tool, arrows move across the field, Enter/Space uses the tool, Esc puts it down.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 5) { setTool(TOOL_IDS[n - 1]); return; }
      if (e.key === 'Escape') { setTool(null); return; }
      const mv: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      if (mv[e.key]) {
        e.preventDefault();
        setSel((s) => { const c = Math.max(0, Math.min(N - 1, (s % N) + mv[e.key][0])), r = Math.max(0, Math.min(N - 1, Math.floor(s / N) + mv[e.key][1])); return r * N + c; });
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel((s) => { const t = toolRef.current; if (t) sc.sim.apply(t, s); return s; }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sc]);

  const pct = Math.round((hud.restored / TILES) * 100);
  const t = sc.sim.tiles[sel];
  const st = stageOf(t);
  const W = WEATHER[hud.weather];
  const banner = outcome === 'won' ? 'The farmland is alive again! 🌱' : outcome === 'desert' ? 'The land has turned to desert…' : outcome === 'time' ? 'Out of time — the soil blew away…' : null;
  const lushness = outcome === 'won' ? 1 : outcome ? 0 : hud.restored / TILES;

  return (
    <div className={`mg mg--soil ${outcome && outcome !== 'won' ? 'is-dusty' : ''}`}>
      <BackdropFade src={`${ART}/bg-lush.webp`} amount={lushness} />
      <div className="soil__hud">
        <button
          className="soil__home"
          onClick={() => (confirmHome || !onLeave ? onLeave?.() : setConfirmHome(true))}
          onBlur={() => setConfirmHome(false)}
          aria-label={confirmHome ? 'Press again to give up and lose a heart' : 'Home'}
        >
          <img src={`${ART}/btn-home.webp`} alt="" draggable={false} />
          {confirmHome && <span className="soil__confirm">Give up? Tap again (−💚)</span>}
        </button>
        <div className="soil__plank soil__plank--leaf" title="Tiles restored and protected" aria-label={`${hud.restored} of ${GOAL_TILES} tiles restored`}>
          <img src={`${ART}/plank-leaf.webp`} alt="" draggable={false} />
          <b>{hud.restored}<small>/{GOAL_TILES}</small></b>
        </div>
        <SoilTimer running={!outcome} onEnd={onTimeUp} />
        <div className="soil__plank soil__plank--bar" aria-label={`${pct}% of the farmland restored, goal ${GOAL * 100}%`}>
          <img src={`${ART}/plank-bar.webp`} alt="" draggable={false} />
          <span className="soil__bar"><i style={{ width: `${pct}%` }} /><em style={{ left: `${GOAL * 100}%` }} /></span>
          <b>{pct}%</b>
        </div>
      </div>

      <div className="soil__strip">
      <p className="soil__tip">Protect the soil! Use sustainable farming techniques to retain moisture and prevent erosion.</p>

      <div className="soil__status">
        <span className={`soil__weather is-${hud.weather}`} title={W.tip}><span aria-hidden>{W.icon}</span> {W.label}</span>
        {hud.warn && !outcome && (
          <span className={`soil__warn is-${hud.warn.kind}`} role="alert">
            {hud.warn.kind === 'wind' ? '💨 Wind' : '🌧️ Rain'} in {hud.warn.in}s — {hud.warn.kind === 'wind' ? 'cover dry soil!' : 'tanks will fill, bare slopes wash away!'}
          </span>
        )}
        <span className="soil__water" title="Stored water for drip irrigation">
          <span aria-hidden>💧</span>
          <span className="soil__meter"><i style={{ width: `${(hud.water / hud.cap) * 100}%` }} /></span>
          <b>{hud.water}/{hud.cap}</b>
        </span>
        <span className={`soil__deserts ${hud.deserts >= DESERT_LIMIT - 2 ? 'is-warn' : ''}`} title="Desertified tiles: this many and the farm is lost">
          🏜️ {hud.deserts}/{DESERT_LIMIT}
        </span>
      </div>
      </div>

      <div className="soil__field" ref={wrap}>
        <canvas
          ref={canvas}
          className="soil__canvas"
          onPointerDown={pick}
          role="application"
          aria-label="Farmland, 4 by 4 tiles. Keys 1 to 5 pick a tool, the arrow keys move between tiles, Enter uses the tool."
        />
        {toast && <div key={toast.id} className="soil__toast" role="status">{toast.text}</div>}
        {banner && <div className={`soil__banner ${outcome === 'won' ? '' : 'is-sad'}`} role="status">{banner}</div>}
      </div>

      <div className="soil__dock">
        <div className="soil__tools" role="toolbar" aria-label="Conservation tools">
          {TOOL_IDS.map((id, k) => (
            <button
              key={id}
              className={`soil__tool ${tool === id ? 'is-on' : ''}`}
              disabled={hud.supply[id] <= 0}
              onClick={() => setTool(id)}
              aria-pressed={tool === id}
              title={`${TOOLS[id].name} (${k + 1})`}
            >
              <img src={`${ART}/tool-${id}.webp`} alt="" draggable={false} />
              <b className="soil__count">{hud.supply[id]}</b>
              <span className="soil__key" aria-hidden>{k + 1}</span>
              <span className="sr-only">{TOOLS[id].name}, {hud.supply[id]} left</span>
            </button>
          ))}
        </div>
        <div className="soil__info" aria-live="polite">
          {tool ? (
            <>
              <h4><img src={`${ART}/tool-${tool}.webp`} alt="" /> {TOOLS[tool].name} <small>×{hud.supply[tool]}</small></h4>
              <p>{TOOLS[tool].blurb}{tool === 'drip' && hud.water < DRIP_COST ? ' You need more stored water.' : ''}</p>
            </>
          ) : (
            <p><b>Pick a tool</b> below (or press 1–5), then tap a tile to use it. Esc puts the tool down.</p>
          )}
          <p className="soil__tile">
            <b>Tile:</b> {STAGE_NAMES[st]}{t.sloped ? ' · sloped' : ''} · 💧 {Math.round(t.m * 100)}% · 🌱 soil {Math.round(t.h * 100)}%
            {(t.mulch || t.plant >= 0 || t.terrace || t.tank) && <> · {[t.mulch && 'mulched', t.plant >= 0 && (plantsHold(t) ? 'rooted' : 'seedlings'), t.terrace && 'terraced', t.tank && 'tank'].filter(Boolean).join(', ')}</>}
            {isRestored(t) ? ' ✅' : ''}
          </p>
        </div>
      </div>
    </div>
  );
}
