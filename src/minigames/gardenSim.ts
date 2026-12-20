/**
 * Grow the Garden: the animated simulation (no DOM). The renderer only reads it, so the slide lock,
 * undo and the win/lose events can be tested without a browser.
 *
 * Board coordinates are the frame artwork's own pixels (604×511). Tiles move in cell units (col,row floats),
 * mapped onto the measured centres of the frame's 16 recessed cells (they're hand-drawn, not perfectly even).
 */
import { FINAL, N, canMove, hasWon, newGrid, slide, spawn, type Dir, type Grid } from './gardenLogic';

export const FRAME = { w: 604, h: 511 };
/** Centres of the frame's cells, row by row (measured from the art). */
const CX = [[139, 249.5, 360, 471.5], [134.5, 248.5, 361.5, 474.5], [132, 248, 363, 477], [129.5, 247, 363.5, 479.5]];
const CY = [[96, 96, 96, 96], [197.5, 197.5, 197, 197.5], [301.5, 301.5, 301.5, 301.5], [407, 407, 407, 407]];
/** Where a (possibly fractional) cell position sits on the frame: bilinear over the measured centres. */
export function cellPoint(col: number, row: number, out: { x: number; y: number }) {
  const c0 = Math.max(0, Math.min(N - 2, Math.floor(col))), r0 = Math.max(0, Math.min(N - 2, Math.floor(row)));
  const fc = col - c0, fr = row - r0;
  const lerp2 = (T: number[][]) => {
    const a = T[r0][c0] + (T[r0][c0 + 1] - T[r0][c0]) * fc;
    const b = T[r0 + 1][c0] + (T[r0 + 1][c0 + 1] - T[r0 + 1][c0]) * fc;
    return a + (b - a) * fr;
  };
  out.x = lerp2(CX); out.y = lerp2(CY);
  return out;
}

const SPEED = 15;           // cells per second, the same for every tile however far it goes
const OVERSHOOT = 0.7;      // easeOutBack strength: a slight overshoot and settle
const easeOutBack = (t: number) => { const c3 = OVERSHOOT + 1; return 1 + c3 * Math.pow(t - 1, 3) + OVERSHOOT * Math.pow(t - 1, 2); };
export const MAX_UNDOS = 3;

export interface TileView {
  id: number; stage: number; alive: boolean;
  /** Slide: from (c0,r0) to (c1,r1) over `dur` seconds. */
  c0: number; r0: number; c1: number; r1: number; t: number; dur: number;
  col: number; row: number;
  /** Half of a merge: disappears when it arrives. */
  dying: boolean;
  scale: number; scaleV: number; rot: number; rotV: number;
  /** Waits this long before popping in (new seeds appear after the slide). */
  delay: number;
}
export interface Particle { on: boolean; x: number; y: number; vx: number; vy: number; rot: number; vr: number; size: number; life: number; max: number; kind: number }
export const PARTICLE_KINDS = 8;   // 0..6 leaves, 7 petal flower

interface Saved { grid: number[]; score: number }

export interface GardenEvents { change?: () => void; win?: () => void; lose?: () => void }

export class GardenSim {
  grid: number[] = [];
  score = 0;
  undosLeft = MAX_UNDOS;
  undosUsed = 0;
  history: Saved[] = [];
  tiles: TileView[] = [];
  particles: Particle[] = Array.from({ length: 220 }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, size: 0, life: 0, max: 1, kind: 0 }));
  sliding = false;
  queued: Dir | null = null;
  over: 'won' | 'lost' | null = null;
  /** 0..1: the board dims when it's lost. */
  dim = 0;
  time = 0;
  showerLeft = 0;
  private nextId = 1;
  private pending = new Map<number, { stage: number; left: number }>();
  private rnd: () => number;
  ev: GardenEvents;

  constructor(ev: GardenEvents = {}, rnd: () => number = Math.random) { this.ev = ev; this.rnd = rnd; }

  get busy() { return this.sliding; }

  /** A fresh game: two tiles, full undos, score 0. */
  reset() {
    this.grid = newGrid(this.rnd);
    this.score = 0; this.history = []; this.undosLeft = MAX_UNDOS; this.undosUsed = 0;
    this.over = null; this.dim = 0; this.sliding = false; this.queued = null; this.pending.clear(); this.showerLeft = 0;
    for (const p of this.particles) p.on = false;
    this.rebuild(true);
    this.ev.change?.();
  }

  /** Display tiles straight from the grid (start, undo). `pop` plants them with the scale-in. */
  private rebuild(pop: boolean) {
    this.tiles = [];
    this.grid.forEach((s, i) => { if (s) this.tiles.push(this.makeTile(s, i, pop ? 0.05 * this.tiles.length : 0, pop)); });
  }
  private makeTile(stage: number, cell: number, delay: number, pop: boolean): TileView {
    const c = cell % N, r = Math.floor(cell / N);
    return { id: this.nextId++, stage, alive: true, c0: c, r0: r, c1: c, r1: r, t: 1, dur: 0, col: c, row: r, dying: false, scale: pop ? 0 : 1, scaleV: pop ? 0 : 0, rot: 0, rotV: 0, delay };
  }

  /**
   * Slide the plants. While a slide is playing, one more move may wait in the queue (the newest replaces it);
   * anything else is dropped, so tiles can never overlap or land in the wrong cell.
   */
  move(dir: Dir): 'moved' | 'queued' | 'nochange' | 'over' {
    if (this.over) return 'over';
    if (this.sliding) { this.queued = dir; return 'queued'; }
    const res = slide(this.grid, dir);
    if (!res.moved) return 'nochange';          // nothing changed: no new tile, no history
    this.history.push({ grid: this.grid.slice(), score: this.score });
    if (this.history.length > 40) this.history.shift();
    this.grid = res.grid;
    this.score += res.gained;

    // Animate: every live tile heads for its new cell at the same speed.
    this.pending.clear();
    for (const m of res.merges) this.pending.set(m.cell, { stage: m.stage, left: 2 });
    const byCell = new Map<number, TileView>();
    for (const t of this.tiles) if (t.alive && !t.dying) byCell.set(t.r1 * N + t.c1, t);
    for (const p of res.paths) {
      const t = byCell.get(p.from);
      if (!t) continue;
      t.c0 = t.col; t.r0 = t.row; t.c1 = p.to % N; t.r1 = Math.floor(p.to / N);
      const dist = Math.abs(t.c1 - t.c0) + Math.abs(t.r1 - t.r0);
      t.dur = dist / SPEED; t.t = dist > 0 ? 0 : 1;
      t.dying = p.merged;
      // The half of a merge that's already in place has arrived: it waits there for its partner.
      if (p.merged && dist === 0) this.arrive(t);
    }

    // The new seed is decided now (so undo restores exactly), and planted once the slide ends.
    if (!hasWon(this.grid)) {
      const sp = spawn(this.grid, this.rnd);
      if (sp) { this.grid[sp.cell] = sp.stage; this.spawnAfter = sp; }
    }
    this.sliding = true;
    this.ev.change?.();
    return 'moved';
  }
  private spawnAfter: { cell: number; stage: number } | null = null;

  /** Undo the last move: the exact board and score from before it. A few per game. */
  undo() {
    if (this.sliding || this.over || !this.history.length || this.undosLeft <= 0) return false;
    const s = this.history.pop()!;
    this.grid = s.grid.slice(); this.score = s.score;
    this.undosLeft--; this.undosUsed++;
    this.queued = null; this.spawnAfter = null; this.pending.clear();
    this.rebuild(false);
    this.ev.change?.();
    return true;
  }

  /** Time ran out (or the game was otherwise stopped): a loss, once. */
  stop() { if (!this.over) { this.over = 'lost'; this.ev.change?.(); this.ev.lose?.(); } }

  update(dt: number) {
    this.time += dt;
    if (this.sliding) {
      let moving = false;
      for (const t of this.tiles) {
        if (!t.alive || t.t >= 1) continue;
        t.t = Math.min(1, t.t + dt / Math.max(1e-6, t.dur));
        const e = easeOutBack(t.t);
        t.col = t.c0 + (t.c1 - t.c0) * e; t.row = t.r0 + (t.r1 - t.r0) * e;
        if (t.t >= 1) {
          t.col = t.c1; t.row = t.r1;
          if (t.dying) this.arrive(t);
        } else moving = true;
      }
      if (!moving) this.endSlide();
    }

    for (const t of this.tiles) {
      if (!t.alive) continue;
      if (t.delay > 0) { t.delay -= dt; continue; }
      // Spring toward full size (overshoots a little, then settles) and a damped sway of the leaves.
      t.scaleV += (380 * (1 - t.scale) - 15 * t.scaleV) * dt;
      t.scale += t.scaleV * dt;
      t.rotV += (-110 * t.rot - 4.5 * t.rotV) * dt;
      t.rot += t.rotV * dt;
    }

    if (this.over === 'lost') this.dim = Math.min(0.55, this.dim + dt * 0.6);
    if (this.showerLeft > 0) {
      this.showerLeft -= dt;
      for (let k = 0; k < 2; k++) if (this.rnd() < dt * 26) this.emit(this.rnd() * FRAME.w, -20, (this.rnd() - 0.5) * 80, 40 + this.rnd() * 80, this.rnd() < 0.45 ? 7 : Math.floor(this.rnd() * 7), 2.6);
    }
    for (const p of this.particles) {
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0 || p.y > FRAME.h + 40) { p.on = false; continue; }
      p.vy += 900 * dt;                       // gravity
      p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 0.9 * dt;   // air drag: leaves flutter rather than drop
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
  }

  /** One half of a merge reached the cell; when both have, the grown plant pops in. */
  private arrive(t: TileView) {
    const cell = t.r1 * N + t.c1, m = this.pending.get(cell);
    if (!m) { t.alive = false; return; }
    // The first half to arrive stays on show until its partner lands on it.
    if (--m.left > 0) return;
    for (const o of this.tiles) if (o.dying && o.alive && o.r1 * N + o.c1 === cell) o.alive = false;
    t.alive = false;
    this.pending.delete(cell);
    const g = this.makeTile(m.stage, cell, 0, false);
    g.scale = 0.55; g.scaleV = 7; g.rotV = 2.4;
    this.tiles.push(g);
    const pt = cellPoint(g.col, g.row, { x: 0, y: 0 });
    // A burst of leaves (and petals once it flowers) that spreads out, then falls.
    const n = 9 + m.stage * 2;
    for (let k = 0; k < n; k++) {
      const a = this.rnd() * Math.PI * 2, sp = 140 + this.rnd() * 220;
      this.emit(pt.x, pt.y - 20, Math.cos(a) * sp, Math.sin(a) * sp - 160, m.stage >= 4 && this.rnd() < 0.5 ? 7 : Math.floor(this.rnd() * 7), 1.1 + this.rnd() * 0.5);
    }
  }

  private endSlide() {
    this.sliding = false;
    this.tiles = this.tiles.filter((t) => t.alive);
    if (this.spawnAfter) { this.tiles.push(this.makeTile(this.spawnAfter.stage, this.spawnAfter.cell, 0.03, true)); this.spawnAfter = null; }
    // The display now matches the grid exactly.
    if (!this.over && hasWon(this.grid)) {
      this.over = 'won';
      this.showerLeft = 2.6;
      this.ev.change?.();
      this.ev.win?.();
      return;
    }
    if (!this.over && !canMove(this.grid)) { this.over = 'lost'; this.ev.change?.(); this.ev.lose?.(); return; }
    this.ev.change?.();
    if (this.queued) { const d = this.queued; this.queued = null; this.move(d); }
  }

  private emit(x: number, y: number, vx: number, vy: number, kind: number, life: number) {
    for (const p of this.particles) {
      if (p.on) continue;
      p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.kind = kind;
      p.rot = this.rnd() * Math.PI * 2; p.vr = (this.rnd() - 0.5) * 9;
      p.size = kind === 7 ? 16 + this.rnd() * 8 : 14 + this.rnd() * 12;
      p.life = life; p.max = life;
      return;
    }
  }

  /** The tile a cell shows right now (for tests): the live, settled tile there. */
  shown(): Grid {
    const g = Array<number>(N * N).fill(0);
    for (const t of this.tiles) if (t.alive && !t.dying) g[t.r1 * N + t.c1] = t.stage;
    return g;
  }
}
export { FINAL };
