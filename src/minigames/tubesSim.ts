/**
 * Chemical Tubes: the animated simulation (no DOM). The renderer only reads from it, so the pour, the
 * liquid volumes and the input lock can be tested without a browser.
 *
 * Coordinates: "local" is the tube image's own pixels (295×812, see TUBE); "world" is the canvas in CSS px.
 * Liquid amounts are in layers (units); a unit is a fixed area of the tube's inner cavity.
 */
import { CAP, isSolved, pour, pourAmount, top, type Board } from './tubesLogic';

/** The processed tube image and its inner cavity, measured from the artwork (local px). */
export const TUBE = {
  w: 295, h: 812,
  left: 47.4, right: 247.8,       // inner glass walls
  neck: 24,                       // the cavity continues up through the rim: liquid reaches the lip from here
  bowlY: 676.2, rx: 100.2, ry: 96, // the rounded bottom: a half-ellipse
  rimTop: 11.4,
  fillY: 228,                     // four layers fill the tube up to here, leaving headroom under the rim
} as const;
const CX = (TUBE.left + TUBE.right) / 2;

/** ---------- cavity geometry: area of liquid below a level line, for any tilt ---------- */
const NPTS = 4 + 26;
const PX = new Float64Array(NPTS), PY = new Float64Array(NPTS);
(() => {
  let i = 0;
  PX[i] = TUBE.left; PY[i++] = TUBE.neck;
  PX[i] = TUBE.right; PY[i++] = TUBE.neck;
  PX[i] = TUBE.right; PY[i++] = TUBE.bowlY;
  for (let k = 1; k <= 26; k++) { const a = (k / 27) * Math.PI; PX[i] = CX + TUBE.rx * Math.cos(a); PY[i++] = TUBE.bowlY + TUBE.ry * Math.sin(a); }
  PX[i] = TUBE.left; PY[i++] = TUBE.bowlY;
})();
export const CAVITY = { x: PX, y: PY, n: NPTS };

// Scratch buffers, reused by every area query (no per-frame allocation).
const S = new Float64Array(NPTS);
const OX = new Float64Array(NPTS * 2), OY = new Float64Array(NPTS * 2);

/** Area of the cavity on the "down" side of the line s = h, where s(p) = p·g and g is gravity in local coords. */
function areaBelow(gx: number, gy: number, h: number) {
  for (let i = 0; i < NPTS; i++) S[i] = PX[i] * gx + PY[i] * gy;
  let m = 0;
  for (let i = 0; i < NPTS; i++) {
    const j = (i + 1) % NPTS;
    const si = S[i] - h, sj = S[j] - h;
    if (si >= 0) { OX[m] = PX[i]; OY[m++] = PY[i]; }
    if ((si >= 0) !== (sj >= 0)) {
      const t = si / (si - sj);
      OX[m] = PX[i] + (PX[j] - PX[i]) * t; OY[m++] = PY[i] + (PY[j] - PY[i]) * t;
    }
  }
  let a = 0;
  for (let i = 0; i < m; i++) { const j = (i + 1) % m; a += OX[i] * OY[j] - OX[j] * OY[i]; }
  return Math.abs(a) / 2;
}
function sRange(gx: number, gy: number) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < NPTS; i++) { const s = PX[i] * gx + PY[i] * gy; if (s < lo) lo = s; if (s > hi) hi = s; }
  return [lo, hi] as const;
}
/** The level line (s = h) that leaves exactly `area` of liquid below it. */
export function levelFor(gx: number, gy: number, area: number) {
  let [lo, hi] = sRange(gx, gy);
  if (area <= 0) return hi;
  for (let k = 0; k < 26; k++) { const mid = (lo + hi) / 2; if (areaBelow(gx, gy, mid) > area) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/** One layer's area: four of them fill the upright tube to fillY. */
export const UNIT_AREA = areaBelow(0, 1, TUBE.fillY) / CAP;

/**
 * How far a tube must tilt before its liquid reaches the lip, for every amount: tilting further than this
 * would spill. Built once: retained[deg] = liquid the tube can hold at that tilt (pouring to the left).
 */
const MAX_TILT = 118;
const RETAINED = new Float64Array(MAX_TILT + 1);
for (let d = 0; d <= MAX_TILT; d++) {
  const a = (-d * Math.PI) / 180;               // tilting left: counter-clockwise
  const gx = Math.sin(a), gy = Math.cos(a);
  RETAINED[d] = areaBelow(gx, gy, TUBE.left * gx + TUBE.neck * gy) / UNIT_AREA;
}
/** Tilt (radians) at which `units` of liquid sits exactly at the lip. */
export function tiltFor(units: number) {
  if (units >= RETAINED[0]) return 0;
  for (let d = 1; d <= MAX_TILT; d++) {
    if (RETAINED[d] <= units) {
      const f = (RETAINED[d - 1] - units) / (RETAINED[d - 1] - RETAINED[d]);
      return ((d - 1 + f) * Math.PI) / 180;
    }
  }
  return (MAX_TILT * Math.PI) / 180;
}

/** ---------- the simulation ---------- */
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const MOVE_S = 0.42, RETURN_S = 0.46;
const FLOW = 2.7;            // layers per second through the stream
const SLOSH_K = 105, SLOSH_C = 2.6;

export interface Layout { W: number; H: number; tubeH: number; k: number; colX: number[]; restTop: number }
export function makeLayout(W: number, H: number, n = 4): Layout {
  // Headroom above the tubes for the pour: the tilted tube rises ~0.75 of its height above the rack.
  const byHeight = (H - 30) / 1.8;
  const byWidth = ((W / n) * 0.66) / (TUBE.w / TUBE.h);
  const tubeH = Math.max(60, Math.min(byHeight, byWidth));
  return { W, H, tubeH, k: tubeH / TUBE.h, colX: Array.from({ length: n }, (_, i) => (W * (2 * i + 1)) / (2 * n)), restTop: H - 16 - tubeH };
}

export interface TubeState {
  /** What the player sees: runs of one colour, bottom first, in (fractional) layers. */
  segC: Int8Array; segV: Float64Array; segN: number;
  lift: number; shake: number;
  /** World position of the pivot (a point on the tube in local coords), and the tilt. */
  px: number; py: number; lx: number; ly: number; angle: number;
  /** Slosh: the liquid surface's own small swing, a damped spring. */
  phi: number; phiV: number;
  lastAngle: number; lastAngV: number; lastPx: number; lastPxV: number;
  glow: number;
}
export interface Bubble { on: boolean; tube: number; x: number; y: number; r: number; vy: number; wob: number; life: number }

export type PourPhase = 'idle' | 'move' | 'pour' | 'drain' | 'return';
export interface PourState {
  phase: PourPhase; t: number; from: number; to: number; n: number; c: number; dir: number;
  poured: number; received: number; theta: number; thetaV: number;
  headD: number; headV: number; tailD: number; tailV: number; landed: boolean;
  sx: number; sy: number; sa: number;
}

export interface SimEvents {
  /** Something the UI shows changed (moves, selection, lock, undo). */
  change?: () => void;
  /** A tube just filled with a single colour. */
  tubeDone?: (tube: number) => void;
  /** The whole board is sorted: fires once per level. */
  solved?: () => void;
  invalid?: (tube: number) => void;
}

export class TubesSim {
  board: Board = [];
  start: Board = [];
  history: Board[] = [];
  moves = 0;
  undos = 0;
  restarts = 0;
  sel: number | null = null;
  solvedFired = false;
  layout: Layout;
  tubes: TubeState[] = [];
  bubbles: Bubble[] = Array.from({ length: 64 }, () => ({ on: false, tube: 0, x: 0, y: 0, r: 0, vy: 0, wob: 0, life: 0 }));
  p: PourState = { phase: 'idle', t: 0, from: 0, to: 0, n: 0, c: 0, dir: 1, poured: 0, received: 0, theta: 0, thetaV: 0, headD: 0, headV: 0, tailD: 0, tailV: 0, landed: false, sx: 0, sy: 0, sa: 0 };
  ev: SimEvents;

  constructor(ev: SimEvents = {}, layout = makeLayout(760, 520)) {
    this.ev = ev;
    this.layout = layout;
  }

  get busy() { return this.p.phase !== 'idle' || this.solvedFired; }

  load(board: Board) {
    this.board = board; this.start = board; this.history = []; this.moves = 0; this.sel = null; this.solvedFired = false;
    this.p.phase = 'idle';
    this.tubes = board.map(() => ({
      segC: new Int8Array(CAP), segV: new Float64Array(CAP), segN: 0, lift: 0, shake: 0,
      px: 0, py: 0, lx: CX, ly: TUBE.rimTop, angle: 0, phi: 0, phiV: 0, lastAngle: 0, lastAngV: 0, lastPx: 0, lastPxV: 0, glow: 0,
    }));
    for (const b of this.bubbles) b.on = false;
    this.snapAll();
    this.ev.change?.();
  }

  setLayout(l: Layout) { this.layout = l; }

  /** Display = board, exactly (after a pour finishes, undo, restart). */
  private snap(i: number) {
    const t = this.tubes[i], src = this.board[i];
    t.segN = 0;
    for (let k = 0; k < src.length; k++) {
      if (t.segN && t.segC[t.segN - 1] === src[k]) t.segV[t.segN - 1] += 1;
      else { t.segC[t.segN] = src[k]; t.segV[t.segN] = 1; t.segN++; }
    }
  }
  private snapAll() { for (let i = 0; i < this.tubes.length; i++) this.snap(i); }

  /** Total liquid a tube is showing, in layers. */
  amount(i: number) { const t = this.tubes[i]; let v = 0; for (let k = 0; k < t.segN; k++) v += t.segV[k]; return v; }

  /** Where a tube's pivot sits when it rests (lifted by `lift`). */
  restPivot(i: number, lx: number, ly: number, lift: number) {
    const L = this.layout;
    return { x: L.colX[i] - (TUBE.w * L.k) / 2 + lx * L.k, y: L.restTop - lift + ly * L.k };
  }
  /** Where the pouring lip goes: just above the target's mouth, a little toward the pourer. */
  pourPivot(to: number, dir: number) {
    const L = this.layout;
    return { x: L.colX[to] + dir * 0.18 * TUBE.rx * L.k, y: L.restTop + TUBE.rimTop * L.k - 0.15 * L.tubeH };
  }
  /** World y of a resting tube's liquid surface. */
  surfaceY(i: number) {
    const L = this.layout;
    const a = this.amount(i);
    const h = a > 1e-6 ? levelFor(0, 1, a * UNIT_AREA) : TUBE.bowlY + TUBE.ry;
    return L.restTop + h * L.k;
  }

  /** Tap a tube: select it, or pour the selected tube into it. Ignored while a pour is playing. */
  tap(i: number) {
    if (this.busy || i < 0 || i >= this.board.length) return 'locked';
    if (this.sel === null) {
      if (!this.board[i].length) { this.bad(i); return 'invalid'; }
      this.sel = i; this.ev.change?.(); return 'select';
    }
    if (this.sel === i) { this.sel = null; this.ev.change?.(); return 'deselect'; }
    const from = this.sel;
    this.sel = null;
    if (!pourAmount(this.board, from, i)) { this.bad(i); this.ev.change?.(); return 'invalid'; }
    this.beginPour(from, i);
    return 'pour';
  }
  private bad(i: number) { this.tubes[i].shake = 0.36; this.ev.invalid?.(i); }

  undo() {
    if (this.busy || !this.history.length) return false;
    this.board = this.history.pop()!; this.moves = Math.max(0, this.moves - 1); this.undos++; this.sel = null;
    this.snapAll(); this.ev.change?.(); return true;
  }
  restart() {
    if (this.busy || (!this.history.length && this.board === this.start)) return false;
    this.board = this.start; this.history = []; this.moves = 0; this.restarts++; this.sel = null;
    this.snapAll(); this.ev.change?.(); return true;
  }

  private beginPour(from: number, to: number) {
    const n = pourAmount(this.board, from, to);
    const next = pour(this.board, from, to)!;
    const p = this.p, s = this.tubes[from];
    p.c = top(this.board[from]);
    this.history.push(this.board);
    this.board = next;
    this.moves++;
    p.from = from; p.to = to; p.n = n; p.dir = from > to ? 1 : -1;
    // Pivot on the lip that faces the target, from wherever the (lifted) tube is now.
    const lx = p.dir > 0 ? TUBE.left : TUBE.right;
    const here = this.restPivot(from, lx, TUBE.neck, s.lift);
    s.lx = lx; s.ly = TUBE.neck; s.px = here.x; s.py = here.y;
    p.sx = here.x; p.sy = here.y; p.sa = 0;
    p.phase = 'move'; p.t = 0; p.poured = 0; p.received = 0;
    p.theta = 0; p.thetaV = 0; p.headD = 0; p.headV = 0; p.tailD = 0; p.tailV = 0; p.landed = false;
    this.ev.change?.();
  }

  private take(i: number, d: number) {
    const t = this.tubes[i];
    t.segV[t.segN - 1] -= d;
    if (t.segV[t.segN - 1] <= 1e-9) t.segN--;
  }
  private give(i: number, c: number, d: number) {
    const t = this.tubes[i];
    if (t.segN && t.segC[t.segN - 1] === c) t.segV[t.segN - 1] += d;
    else { t.segC[t.segN] = c; t.segV[t.segN] = d; t.segN++; }
    t.phiV += (Math.random() - 0.5) * 2.2 * d;   // the stream stirs the surface
  }
  private isDone(i: number) { const t = this.board[i]; return t.length === CAP && t.every((c) => c === t[0]); }

  /** Gravity for the stream, scaled so a tube reads as ~15 cm tall. */
  private get G() { return (9.8 / 0.15) * this.layout.tubeH; }

  update(dt: number) {
    const L = this.layout, p = this.p;
    for (let i = 0; i < this.tubes.length; i++) {
      const t = this.tubes[i];
      const lifting = p.phase === 'idle' || i !== p.from;
      if (lifting) {
        const want = this.sel === i ? 0.09 * L.tubeH : 0;
        t.lift += (want - t.lift) * Math.min(1, dt * 16);
        const r = this.restPivot(i, t.lx, t.ly, t.lift);
        t.px = r.x; t.py = r.y;
      }
      if (t.shake > 0) t.shake = Math.max(0, t.shake - dt);
      if (t.glow > 0) t.glow = Math.max(0, t.glow - dt * 0.55);
    }

    if (p.phase !== 'idle') {
      const s = this.tubes[p.from];
      const fall = () => this.surfaceY(p.to) - s.py;
      if (p.phase === 'move') {
        p.t = Math.min(1, p.t + dt / MOVE_S);
        const e = ease(p.t), dst = this.pourPivot(p.to, p.dir);
        p.theta = tiltFor(this.amount(p.from)) * e;
        s.px = p.sx + (dst.x - p.sx) * e; s.py = p.sy + (dst.y - p.sy) * e;
        s.angle = -p.dir * p.theta;
        if (p.t >= 1) { p.phase = 'pour'; p.headV = 0.6 * L.tubeH; }
      } else {
        const dst = this.pourPivot(p.to, p.dir);
        if (p.phase !== 'return') { s.px = dst.x; s.py = dst.y; }
        if (p.phase === 'pour' || p.phase === 'drain') {
          if (p.phase === 'pour') {
            const d = Math.min(FLOW * dt, p.n - p.poured);
            p.poured += d; this.take(p.from, d);
            if (p.poured >= p.n - 1e-9) { p.poured = p.n; p.phase = 'drain'; p.tailV = 0.6 * L.tubeH; }
          }
          // The tilt follows the falling level smoothly (critically damped), so liquid stays at the lip.
          const want = tiltFor(this.amount(p.from)), w = 11;
          p.thetaV += (w * w * (want - p.theta) - 2 * w * p.thetaV) * dt;
          p.theta += p.thetaV * dt;
          s.angle = -p.dir * p.theta;
          // The stream's head falls under gravity, speeding up; the target only fills once it lands.
          const D = fall();
          if (!p.landed) { p.headV += this.G * dt; p.headD += p.headV * dt; if (p.headD >= D) { p.headD = D; p.landed = true; } }
          if (p.landed) {
            const add = Math.min(FLOW * dt, p.poured - p.received);
            if (add > 0) { p.received += add; this.give(p.to, p.c, add); }
          }
          if (p.phase === 'drain') { p.tailV += this.G * dt; p.tailD += p.tailV * dt; }
          if (p.phase === 'drain' && p.tailD >= D && p.received >= p.n - 1e-9) {
            // Every drop has landed: the display now equals the board exactly.
            this.snap(p.from); this.snap(p.to);
            if (this.isDone(p.to)) this.celebrate(p.to);
            p.phase = 'return'; p.t = 0; p.sx = s.px; p.sy = s.py; p.sa = s.angle; s.lift = 0;
          }
        } else if (p.phase === 'return') {
          p.t = Math.min(1, p.t + dt / RETURN_S);
          const e = ease(p.t), home = this.restPivot(p.from, s.lx, s.ly, 0);
          s.px = p.sx + (home.x - p.sx) * e; s.py = p.sy + (home.y - p.sy) * e;
          s.angle = p.sa * (1 - e);
          if (p.t >= 1) {
            s.angle = 0; p.phase = 'idle';
            if (!this.solvedFired && isSolved(this.board)) {
              this.solvedFired = true;
              this.board.forEach((tb, i) => { if (tb.length) this.celebrate(i); });
              this.ev.change?.();
              this.ev.solved?.();
            } else this.ev.change?.();
          }
        }
      }
    }

    // Slosh: each surface is a damped spring, kicked by the tube's turning and sideways acceleration.
    for (const t of this.tubes) {
      const av = dt > 0 ? (t.angle - t.lastAngle) / dt : 0;
      const aa = dt > 0 ? (av - t.lastAngV) / dt : 0;
      const vx = dt > 0 ? (t.px - t.lastPx) / dt : 0;
      const ax = dt > 0 ? (vx - t.lastPxV) / dt : 0;
      t.lastAngle = t.angle; t.lastAngV = av; t.lastPx = t.px; t.lastPxV = vx;
      const drive = -0.035 * aa - (0.9 * ax) / Math.max(1, L.tubeH);
      t.phiV += (drive - SLOSH_K * t.phi - SLOSH_C * t.phiV) * dt;
      t.phi = Math.max(-0.22, Math.min(0.22, t.phi + t.phiV * dt));
    }

    for (const b of this.bubbles) {
      if (!b.on) continue;
      b.life -= dt; b.y -= b.vy * dt; b.wob += dt * 7;
      const surf = this.surfaceLocal(b.tube);
      if (b.life <= 0 || b.y - b.r < surf) b.on = false;
    }
  }

  /** Local y of a tube's (upright) liquid surface. */
  surfaceLocal(i: number) { const a = this.amount(i); return a > 1e-6 ? levelFor(0, 1, a * UNIT_AREA) : TUBE.bowlY + TUBE.ry; }

  private celebrate(i: number) {
    this.tubes[i].glow = 1;
    this.ev.tubeDone?.(i);
    let n = 14;
    const surf = this.surfaceLocal(i);
    for (const b of this.bubbles) {
      if (b.on) continue;
      b.on = true; b.tube = i;
      b.x = TUBE.left + 18 + Math.random() * (TUBE.right - TUBE.left - 36);
      b.y = surf + 40 + Math.random() * (TUBE.bowlY + TUBE.ry * 0.6 - surf - 40);
      b.r = 5 + Math.random() * 9; b.vy = 90 + Math.random() * 140; b.wob = Math.random() * 6; b.life = 2.6;
      if (--n === 0) break;
    }
  }
}
