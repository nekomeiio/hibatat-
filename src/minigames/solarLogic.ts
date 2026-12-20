/**
 * Solar Panel Light: the optics, the puzzle generator and the simulation. No DOM here.
 *
 * World units are scene pixels (see Layout), y pointing down. A panel is a thin box: its front edge
 * is a mirror through the panel's pivot, and its body lies behind that edge. Light that reaches the front edge
 * reflects (angle of incidence = angle of reflection, d' = d − 2(d·n)n); light that touches any other edge of
 * the box stops there, so a beam can never pass through a panel from behind.
 */

export const COLOURS = ['yellow', 'green', 'red'] as const;
export type Colour = (typeof COLOURS)[number];

export const PANEL_LEN = 150;        // the mirror's length
export const PANEL_DEPTH = 56;       // the body behind it (drawn exactly this deep)
export const SNAP = 5;               // degrees

/** Where everything stands. A wide scene for laptops and landscape screens, a tall one for phones held upright. */
export interface Layout {
  name: 'wide' | 'tall';
  w: number; h: number;
  lamp: Vec;                                  // where the beam leaves the lamp, heading right
  houseX: number[]; houseBase: number; houseW: number;
  box: { half: number; top: number; bottom: number };   // the part of a house that catches light
  area: { x0: number; x1: number; y0: number; y1: number };   // where panels may stand
  first: [number, number];                    // x range for the first panel, on the lamp's line
  gap: number; step: [number, number]; aimTol: number;
}
export const WIDE: Layout = {
  name: 'wide', w: 1600, h: 900, lamp: { x: 206, y: 378 },
  houseX: [435, 798, 1167], houseBase: 842, houseW: 300, box: { half: 122, top: 618, bottom: 832 },
  area: { x0: 380, x1: 1490, y0: 150, y1: 520 }, first: [430, 570], gap: 215, step: [210, 360], aimTol: 60,
};
export const TALL: Layout = {
  name: 'tall', w: 820, h: 1340, lamp: { x: 170, y: 300 },
  houseX: [140, 410, 680], houseBase: 1290, houseW: 240, box: { half: 98, top: 1112, bottom: 1282 },
  area: { x0: 240, x1: 760, y0: 170, y1: 930 }, first: [330, 410], gap: 200, step: [190, 320], aimTol: 48,
};
export const houseBox = (L: Layout, i: number) => ({ x0: L.houseX[i] - L.box.half, x1: L.houseX[i] + L.box.half, y0: L.box.top, y1: L.box.bottom });

export interface Vec { x: number; y: number }
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
/** Front normal of a panel turned by `a` radians: at 0 the mirror lies flat and faces up. */
export const normalOf = (a: number): Vec => ({ x: Math.sin(a), y: -Math.cos(a) });
export const alongOf = (a: number): Vec => ({ x: Math.cos(a), y: Math.sin(a) });
export const reflect = (d: Vec, n: Vec): Vec => { const k = 2 * (d.x * n.x + d.y * n.y); return { x: d.x - k * n.x, y: d.y - k * n.y }; };
const cross = (a: Vec, b: Vec) => a.x * b.y - a.y * b.x;
export const wrapDeg = (d: number) => ((d % 360) + 540) % 360 - 180;   // −180..180

/** Distance along the ray to segment a→b, or Infinity. */
function raySeg(o: Vec, d: Vec, a: Vec, b: Vec): number {
  const e = { x: b.x - a.x, y: b.y - a.y };
  const den = cross(d, e);
  if (Math.abs(den) < 1e-9) return Infinity;
  const w = { x: a.x - o.x, y: a.y - o.y };
  const t = cross(w, e) / den, s = cross(w, d) / den;
  return t > 1e-6 && s >= 0 && s <= 1 ? t : Infinity;
}
function rayBox(o: Vec, d: Vec, b: { x0: number; x1: number; y0: number; y1: number }): number {
  let t0 = -Infinity, t1 = Infinity;
  for (const [p, v, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1]] as const) {
    if (Math.abs(v) < 1e-12) { if (p < lo || p > hi) return Infinity; continue; }
    let a = (lo - p) / v, c = (hi - p) / v;
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c);
  }
  return t1 >= t0 && t0 > 1e-6 ? t0 : Infinity;
}

export interface PanelGeom { x: number; y: number; a: number }
/** The four edges of a panel's box; edge 0 is the mirror. */
export function panelEdges(p: PanelGeom): [Vec, Vec][] {
  const u = alongOf(p.a), n = normalOf(p.a), h = PANEL_LEN / 2;
  const f1 = { x: p.x - u.x * h, y: p.y - u.y * h }, f2 = { x: p.x + u.x * h, y: p.y + u.y * h };
  const b1 = { x: f1.x - n.x * PANEL_DEPTH, y: f1.y - n.y * PANEL_DEPTH }, b2 = { x: f2.x - n.x * PANEL_DEPTH, y: f2.y - n.y * PANEL_DEPTH };
  return [[f1, f2], [b1, b2], [f1, b1], [f2, b2]];
}

export type End =
  | { kind: 'house'; i: number }
  | { kind: 'blocked'; i: number }        // hit a panel's back or side
  | { kind: 'out' };
export interface Trace { pts: Vec[]; via: number[]; end: End; len: number[] }

/** Follows the light from the lamp through every reflection. `pts` are the corners of the beam. */
export function trace(panels: PanelGeom[], L: Layout, target?: Trace): Trace {
  const out = target ?? { pts: [], via: [], end: { kind: 'out' }, len: [] };
  out.pts.length = 0; out.via.length = 0; out.len.length = 0;
  let o: Vec = { x: L.lamp.x, y: L.lamp.y }, d: Vec = { x: 1, y: 0 };
  out.pts.push({ ...o });
  let total = 0;
  for (let bounce = 0; bounce < 16; bounce++) {
    let best = Infinity, hitPanel = -1, hitEdge = -1, hitHouse = -1;
    panels.forEach((p, i) => {
      panelEdges(p).forEach(([a, b], e) => { const t = raySeg(o, d, a, b); if (t < best) { best = t; hitPanel = i; hitEdge = e; hitHouse = -1; } });
    });
    for (let h = 0; h < 3; h++) { const t = rayBox(o, d, houseBox(L, h)); if (t < best) { best = t; hitHouse = h; hitPanel = -1; } }
    if (best === Infinity) {
      // leaves the scene: run it to the edge of the world
      const tx = d.x > 0 ? (L.w + 40 - o.x) / d.x : d.x < 0 ? (-40 - o.x) / d.x : Infinity;
      const ty = d.y > 0 ? (L.h + 40 - o.y) / d.y : d.y < 0 ? (-40 - o.y) / d.y : Infinity;
      best = Math.min(tx, ty);
    }
    const hit = { x: o.x + d.x * best, y: o.y + d.y * best };
    out.pts.push(hit); total += best; out.len.push(total);
    if (hitHouse >= 0) { out.end = { kind: 'house', i: hitHouse }; return out; }
    if (hitPanel < 0) { out.end = { kind: 'out' }; return out; }
    const n = normalOf(panels[hitPanel].a);
    if (hitEdge !== 0 || d.x * n.x + d.y * n.y >= 0) { out.end = { kind: 'blocked', i: hitPanel }; return out; }
    d = reflect(d, n);
    o = hit;
    out.via.push(hitPanel);
  }
  out.end = { kind: 'out' };
  return out;
}

/* ---------- the puzzle ---------- */
export interface Puzzle { colour: Colour; houses: Colour[]; target: number; panels: { x: number; y: number; solution: number; start: number }[] }

const shuffle = <T,>(a: T[], r: () => number) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const distSeg = (p: Vec, a: Vec, b: Vec) => {
  const ex = b.x - a.x, ey = b.y - a.y, L = ex * ex + ey * ey;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / L));
  return Math.hypot(p.x - a.x - t * ex, p.y - a.y - t * ey);
};

/**
 * Builds a puzzle that always has a solution: the light is walked forward from the lamp, each panel is
 * placed where the previous reflection points and given an angle (a multiple of 5°) that sends the light on,
 * and the last one sends it into the target house. The whole path is then re-checked with the real tracer.
 * The panels start turned well away from that solution, and the start must not already light the house.
 */
export function generate(L: Layout, r: () => number = Math.random): Puzzle {
  // If a combination is ever too tight for this scene, pick another rather than give up.
  for (let pick = 0; pick < 12; pick++) { const p = attempt(L, r); if (p) return p; }
  throw new Error('could not build a solvable puzzle');
}
function attempt(L: Layout, r: () => number): Puzzle | null {
  const AREA = L.area;
  // Choose the count, colours and target first, so each is truly random; only the layout is retried.
  const count = 3 + Math.floor(r() * 3);
  const houses = shuffle([...COLOURS], r);
  const target = Math.floor(r() * 3);
  for (let tries = 0; tries < 6000; tries++) {
    const pts: Vec[] = [{ x: L.first[0] + r() * (L.first[1] - L.first[0]), y: L.lamp.y }];
    const sol: number[] = [];
    let d: Vec = { x: 1, y: 0 };
    let ok = true;
    for (let k = 0; k < count && ok; k++) {
      const p = pts[k];
      const angles = shuffle(Array.from({ length: 72 }, (_, i) => i * SNAP), r);
      let placed = false;
      for (const A of angles) {
        const n = normalOf(rad(A));
        const dn = d.x * n.x + d.y * n.y;
        // light must meet the front, not too glancing and not straight back on itself
        if (dn > -0.3 || dn < -0.94) continue;
        const o = reflect(d, n);
        if (k < count - 1) {
          const s = L.step[0] + r() * (L.step[1] - L.step[0]);
          const q = { x: p.x + o.x * s, y: p.y + o.y * s };
          if (q.x < AREA.x0 || q.x > AREA.x1 || q.y < AREA.y0 || q.y > AREA.y1) continue;
          if (pts.some((c) => Math.hypot(c.x - q.x, c.y - q.y) < L.gap)) continue;
          if (q.x < pts[0].x + 40 && Math.abs(q.y - L.lamp.y) < 120) continue;     // keep the lamp's line clear
          if (Math.abs(q.x - L.lamp.x) < 200 && Math.abs(q.y - L.lamp.y) < 260) continue;   // and the lamp itself
          pts.push(q); sol.push(A); d = o; placed = true; break;
        } else {
          if (o.y < 0.35) continue;                                            // must head down to the houses
          const b = houseBox(L, target);
          const t = (b.y0 + 40 - p.y) / o.y, x = p.x + o.x * t;
          if (Math.abs(x - L.houseX[target]) > L.aimTol) continue;                    // into the middle of the house
          sol.push(A); placed = true; break;
        }
      }
      if (!placed) ok = false;
    }
    if (!ok) continue;
    const panels = pts.map((p, i) => ({ x: p.x, y: p.y, a: rad(sol[i]) }));
    // the real tracer must agree: every panel in order, then the target
    const tr = trace(panels, L);
    if (tr.end.kind !== 'house' || tr.end.i !== target || tr.via.join() !== panels.map((_, i) => i).join()) continue;
    // keep the beam well clear of panels it isn't meant to touch, and of the other houses
    let clear = true;
    for (let s = 0; s + 1 < tr.pts.length && clear; s++) {
      panels.forEach((p, i) => { if (i !== s - 1 && i !== s && distSeg(p, tr.pts[s], tr.pts[s + 1]) < PANEL_LEN / 2 + 34) clear = false; });
      for (let h = 0; h < 3; h++) if (h !== target) {
        const b = houseBox(L, h), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
        if (distSeg({ x: cx, y: cy }, tr.pts[s], tr.pts[s + 1]) < L.houseW * 0.55) clear = false;
      }
    }
    if (!clear) continue;
    // starting turns: 35°–150° away from the solution, in 5° steps, and not already solved
    for (let tries = 0; tries < 40; tries++) {
      const start = sol.map((A) => A + (r() < 0.5 ? -1 : 1) * SNAP * (7 + Math.floor(r() * 24)));
      const st = trace(pts.map((p, i) => ({ x: p.x, y: p.y, a: rad(start[i]) })), L);
      if (st.end.kind === 'house' && st.end.i === target) continue;
      return { colour: houses[target], houses, target, panels: pts.map((p, i) => ({ x: p.x, y: p.y, solution: sol[i], start: start[i] })) };
    }
  }
  return null;
}

/* ---------- the simulation ---------- */
export interface PanelState { x: number; y: number; a: number; vel: number; target: number; solution: number; dragging: boolean }
export interface SolarEvents {
  change?: () => void; win?: () => void; wrong?: (house: number) => void; connect?: (panel: number) => void;
  /** The right house, but the light skipped some panels on the way. */
  skipped?: (missing: number) => void;
}

const K = 190, DAMP = 2 * Math.sqrt(K) * 0.72;   // a little under critical: turns settle with a soft overshoot

export class SolarSim {
  puzzle!: Puzzle;
  panels: PanelState[] = [];
  beam: Trace = { pts: [], via: [], end: { kind: 'out' }, len: [] };
  over: null | 'won' | 'lost' = null;
  time = 0;
  wonAt = 0;
  ev: SolarEvents = {};
  private landed = '';            // where the settled beam last came to rest (so feedback fires once per landing)
  private chain = 0;              // panels lit in order, for the "connect" flash
  /** How many different panels the light reflects off right now. */
  lit = 0;

  readonly layout: Layout;
  constructor(layout: Layout = WIDE, r?: () => number) { this.layout = layout; this.reset(r); }

  reset(r?: () => number) {
    this.puzzle = generate(this.layout, r);
    this.panels = this.puzzle.panels.map((p) => ({ x: p.x, y: p.y, a: rad(p.start), vel: 0, target: p.start, solution: p.solution, dragging: false }));
    this.over = null; this.time = 0; this.landed = ''; this.chain = 0; this.lit = 0;
    this.retrace();
  }

  get geoms(): PanelGeom[] { return this.panels; }
  retrace() { trace(this.panels, this.layout, this.beam); }

  /** Turn by whole snap steps (keys, taps on the handle). */
  turn(i: number, steps: number) {
    if (this.over) return;
    const p = this.panels[i];
    p.target = Math.round(p.target / SNAP) * SNAP + steps * SNAP;
  }
  /** Free turning while dragging (degrees, unsnapped). */
  drag(i: number, targetDeg: number) {
    if (this.over) return;
    const p = this.panels[i];
    p.dragging = true; p.target = targetDeg;
  }
  /** Let go: carry a flick a little further, then rest on the nearest 5°. */
  release(i: number, flickDegPerSec = 0) {
    const p = this.panels[i];
    p.dragging = false;
    const carry = Math.max(-40, Math.min(40, flickDegPerSec * 0.09));
    p.target = Math.round((p.target + carry) / SNAP) * SNAP;
  }

  settled() { return this.panels.every((p) => !p.dragging && Math.abs(deg(p.a) - p.target) < 0.35 && Math.abs(p.vel) < 0.06); }

  update(dt: number) {
    this.time += dt;
    for (const p of this.panels) {
      const goal = rad(p.target);
      p.vel += (K * (goal - p.a) - DAMP * p.vel) * dt;
      p.a += p.vel * dt;
      if (!p.dragging && Math.abs(goal - p.a) < 1e-4 && Math.abs(p.vel) < 1e-3) { p.a = goal; p.vel = 0; }
    }
    this.retrace();
    const b = this.beam;
    // a new panel joins the chain (in order) → flash it
    let chain = 0;
    while (chain < b.via.length && b.via[chain] === chain) chain++;
    if (chain > this.chain) this.ev.connect?.(chain - 1);
    this.chain = chain;
    const lit = new Set(b.via).size;
    if (lit !== this.lit) { this.lit = lit; this.ev.change?.(); }
    if (this.over) return;
    if (!this.settled()) { this.landed = ''; return; }
    const key = b.end.kind === 'house' ? `h${b.end.i}` : b.end.kind;
    if (key === this.landed) return;
    this.landed = key;
    if (b.end.kind !== 'house') return;
    // The light has to travel through every panel to count.
    if (b.end.i === this.puzzle.target && lit < this.panels.length) this.ev.skipped?.(this.panels.length - lit);
    else if (b.end.i === this.puzzle.target) { this.over = 'won'; this.wonAt = this.time; this.ev.win?.(); this.ev.change?.(); }
    else this.ev.wrong?.(b.end.i);
  }

  timeUp() { if (this.over) return false; this.over = 'lost'; this.ev.change?.(); return true; }
}
