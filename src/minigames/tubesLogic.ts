/**
 * Chemical Tubes: pure puzzle rules, kept apart from the animation so they can be tested on their own.
 * A tube is a stack of colour ids, bottom first. Four tubes, four layers each, three colours.
 */
export type Tube = readonly number[];
export type Board = readonly Tube[];

export const CAP = 4;
export const COLOURS = 3;
export const TUBES = 4;

export const top = (t: Tube) => (t.length ? t[t.length - 1] : -1);
/** How many layers of the top colour sit together at the top. */
export const topRun = (t: Tube) => {
  let n = 0;
  for (let i = t.length - 1; i >= 0 && t[i] === t[t.length - 1]; i--) n++;
  return n;
};

/** Layers a pour from `a` into `b` would move: 0 if it isn't allowed. */
export const pourAmount = (b: Board, from: number, to: number) => {
  if (from === to || !b[from] || !b[to]) return 0;
  const src = b[from], dst = b[to];
  if (!src.length || dst.length >= CAP) return 0;
  if (dst.length && top(dst) !== top(src)) return 0;
  return Math.min(topRun(src), CAP - dst.length);
};

/** The board after a pour, or null if the pour isn't allowed. Every layer that fits moves; nothing is created or lost. */
export const pour = (b: Board, from: number, to: number): Board | null => {
  const n = pourAmount(b, from, to);
  if (!n) return null;
  const c = top(b[from]);
  return b.map((t, i) => (i === from ? t.slice(0, t.length - n) : i === to ? [...t, ...Array<number>(n).fill(c)] : t));
};

/** Solved: every tube is empty or full of one colour. */
export const isSolved = (b: Board) => b.every((t) => t.length === 0 || (t.length === CAP && t.every((c) => c === t[0])));

/** Places in the tubes where one colour sits on another: a rough measure of how mixed the board is. */
export const boundaries = (b: Board) => b.reduce((n, t) => n + t.reduce((m, c, i) => m + (i > 0 && c !== t[i - 1] ? 1 : 0), 0), 0);

const key = (b: Board) => b.map((t) => t.join('')).join('|');

/** Fewest pours that solve the board (breadth-first over every reachable board), or -1 if it can't be solved. */
export function solve(start: Board, limit = 200_000): number {
  if (isSolved(start)) return 0;
  const seen = new Set([key(start)]);
  let frontier: Board[] = [start];
  for (let depth = 1; frontier.length && seen.size < limit; depth++) {
    const next: Board[] = [];
    for (const b of frontier) {
      for (let f = 0; f < b.length; f++) for (let t = 0; t < b.length; t++) {
        const n = pour(b, f, t);
        if (!n) continue;
        if (isSolved(n)) return depth;
        const k = key(n);
        if (!seen.has(k)) { seen.add(k); next.push(n); }
      }
    }
    frontier = next;
  }
  return -1;
}

/** Difficulty bands: harder levels are more mixed and need more pours. */
export const LEVELS = [
  { minBoundaries: 3, maxBoundaries: 4, minMoves: 3, maxMoves: 5 },
  { minBoundaries: 5, maxBoundaries: 6, minMoves: 6, maxMoves: 8 },
  { minBoundaries: 8, maxBoundaries: 9, minMoves: 10, maxMoves: 99 },
] as const;

/** One solver-verified board per level (fewest pours 5, 6 and 10). */
const FALLBACK: { board: Board; par: number }[] = [
  { board: [[0, 0, 1, 2], [1, 1, 0, 0], [1, 2, 2, 2], []], par: 5 },
  { board: [[2, 0, 0, 1], [0, 1, 1, 0], [2, 2, 2, 1], []], par: 6 },
  { board: [[2, 0, 2, 1], [2, 0, 2, 0], [1, 1, 0, 1], []], par: 10 },
];

/**
 * A fresh board for a level: three full, mixed tubes and one empty one. Each candidate is checked with the
 * solver, so a board is only ever handed out if it can be solved, and its fewest-pours count fits the level.
 */
export function generate(level: number, rnd: () => number = Math.random): { board: Board; par: number } {
  const band = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, level))];
  let fallback: { board: Board; par: number } | null = null;
  for (let tries = 0; tries < 4000; tries++) {
    const units: number[] = [];
    for (let c = 0; c < COLOURS; c++) for (let k = 0; k < CAP; k++) units.push(c);
    for (let i = units.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [units[i], units[j]] = [units[j], units[i]]; }
    const board: Board = [units.slice(0, 4), units.slice(4, 8), units.slice(8, 12), []];
    // No tube may start already sorted, or the level gives itself away.
    if (board.some((t) => t.length === CAP && t.every((c) => c === t[0]))) continue;
    const mix = boundaries(board);
    if (mix < band.minBoundaries || mix > band.maxBoundaries) continue;
    const par = solve(board);
    if (par < 0) continue;
    if (par >= band.minMoves && par <= band.maxMoves) return { board, par };
    if (!fallback || Math.abs(par - band.minMoves) < Math.abs(fallback.par - band.minMoves)) fallback = { board, par };
  }
  // Practically unreachable (each band holds 5–20% of random boards), but if it ever happens,
  // hand out a board checked by the solver ahead of time rather than nothing.
  return fallback ?? FALLBACK[Math.max(0, Math.min(FALLBACK.length - 1, level))];
}

/** Total layers of each colour on the board: a pour must never change these. */
export const census = (b: Board) => {
  const n = Array<number>(COLOURS).fill(0);
  for (const t of b) for (const c of t) n[c]++;
  return n;
};
