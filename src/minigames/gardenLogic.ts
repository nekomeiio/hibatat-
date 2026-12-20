/**
 * Grow the Garden: pure 2048 rules over plant stages (no DOM, no animation), so they can be tested alone.
 * The grid is 16 cells, row by row; 0 is empty, 1..FINAL is a plant stage.
 */
export const N = 4;
export const FINAL = 6;
export type Dir = 'left' | 'right' | 'up' | 'down';
export type Grid = readonly number[];

/** Stage names, smallest to largest. */
export const STAGES = ['Seed', 'Sprout', 'Young plant', 'Flower bud', 'Blooming flower', 'Tomato plant'];
/** 2048 values: a seed is 2, every stage doubles. A merge scores the value of the plant it grows. */
export const value = (stage: number) => 2 ** stage;

/** The cells of each line, listed from the edge the tiles slide toward. */
export function lines(dir: Dir): number[][] {
  const out: number[][] = [];
  for (let k = 0; k < N; k++) {
    const line: number[] = [];
    for (let j = 0; j < N; j++) {
      if (dir === 'left') line.push(k * N + j);
      else if (dir === 'right') line.push(k * N + (N - 1 - j));
      else if (dir === 'up') line.push(j * N + k);
      else line.push((N - 1 - j) * N + k);
    }
    out.push(line);
  }
  return out;
}

/** Where each tile went: a slide, or one half of a merge. */
export interface Path { from: number; to: number; merged: boolean }
export interface SlideResult { grid: number[]; moved: boolean; gained: number; paths: Path[]; merges: { cell: number; stage: number }[] }

/**
 * Slide every tile toward `dir`, exactly as in 2048: tiles are taken from the leading edge back, each
 * merges with the tile in front if it's the same stage and that tile hasn't merged already this move.
 */
export function slide(grid: Grid, dir: Dir): SlideResult {
  const out = Array<number>(N * N).fill(0);
  const paths: Path[] = [];
  const merges: { cell: number; stage: number }[] = [];
  let gained = 0;
  for (const line of lines(dir)) {
    let place = 0;                       // next free slot in this line
    let lastStage = 0, lastMerged = true; // the tile in the slot before `place`
    for (const cell of line) {
      const s = grid[cell];
      if (!s) continue;
      if (!lastMerged && lastStage === s && s < FINAL) {
        const to = line[place - 1];
        out[to] = s + 1;
        gained += value(s + 1);
        paths.push({ from: cell, to, merged: true });
        // The tile it merged into is the other half of this merge.
        const partner = paths.find((p) => p.to === to && !p.merged);
        if (partner) partner.merged = true;
        merges.push({ cell: to, stage: s + 1 });
        lastMerged = true;
      } else {
        const to = line[place++];
        out[to] = s;
        paths.push({ from: cell, to, merged: false });
        lastStage = s; lastMerged = false;
      }
    }
  }
  const moved = out.some((v, i) => v !== grid[i]);
  return { grid: out, moved, gained, paths, merges };
}

/** A new tile in a random empty cell: a Seed 90% of the time, a Sprout 10%. Null if the board is full. */
export function spawn(grid: Grid, rnd: () => number = Math.random): { cell: number; stage: number } | null {
  const empty: number[] = [];
  grid.forEach((v, i) => { if (!v) empty.push(i); });
  if (!empty.length) return null;
  return { cell: empty[Math.floor(rnd() * empty.length)], stage: rnd() < 0.9 ? 1 : 2 };
}

export const hasWon = (grid: Grid) => grid.some((v) => v >= FINAL);
/** Any move left: an empty cell, or two equal neighbours (that could still grow). */
export function canMove(grid: Grid) {
  for (let i = 0; i < N * N; i++) {
    if (!grid[i]) return true;
    const r = Math.floor(i / N), c = i % N;
    if (c < N - 1 && grid[i] === grid[i + 1] && grid[i] < FINAL) return true;
    if (r < N - 1 && grid[i] === grid[i + N] && grid[i] < FINAL) return true;
  }
  return false;
}

/** The starting board: two tiles. */
export function newGrid(rnd: () => number = Math.random): number[] {
  const g = Array<number>(N * N).fill(0);
  for (let k = 0; k < 2; k++) { const s = spawn(g, rnd)!; g[s.cell] = s.stage; }
  return g;
}
