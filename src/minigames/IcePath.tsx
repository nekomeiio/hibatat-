import { useState } from 'react';
import type { GameProps } from './Shell';

// P penguin, F fish, . ice, W water, R rock, B movable ice block (on ice)
const LEVEL = [
  'RRB.RR',
  'PWW.WF',
  'R.BRB.',
  'RR..RR',
];

type Tile = 'ice' | 'water' | 'rock';
interface Board { tiles: Tile[][]; blocks: string[]; start: [number, number]; goal: [number, number] }

const parse = (): Board => {
  const blocks: string[] = [];
  let start: [number, number] = [0, 0], goal: [number, number] = [0, 0];
  const tiles = LEVEL.map((row, r) =>
    row.split('').map((ch, c): Tile => {
      if (ch === 'P') start = [r, c];
      if (ch === 'F') goal = [r, c];
      if (ch === 'B') blocks.push(`${r},${c}`);
      return ch === 'W' ? 'water' : ch === 'R' ? 'rock' : 'ice';
    }),
  );
  return { tiles, blocks, start, goal };
};

const DIRS: Record<string, [number, number]> = { '↑': [-1, 0], '↓': [1, 0], '←': [0, -1], '→': [0, 1] };

/** Walkable path from penguin to fish over ice not occupied by loose blocks. */
const findPath = (b: Board): [number, number][] | null => {
  const key = (r: number, c: number) => `${r},${c}`;
  const prev = new Map<string, string | null>([[key(...b.start), null]]);
  const q: [number, number][] = [b.start];
  while (q.length) {
    const [r, c] = q.shift()!;
    if (r === b.goal[0] && c === b.goal[1]) {
      const path: [number, number][] = [];
      let k: string | null = key(r, c);
      while (k) {
        path.unshift(k.split(',').map(Number) as [number, number]);
        k = prev.get(k)!;
      }
      return path;
    }
    for (const [dr, dc] of Object.values(DIRS)) {
      const nr = r + dr, nc = c + dc;
      if (b.tiles[nr]?.[nc] !== 'ice' || b.blocks.includes(key(nr, nc)) || prev.has(key(nr, nc))) continue;
      prev.set(key(nr, nc), key(r, c));
      q.push([nr, nc]);
    }
  }
  return null;
};

export function IcePath({ onFinish }: GameProps) {
  const [board, setBoard] = useState(parse);
  const [sel, setSel] = useState<string | null>(null);
  const [moves, setMoves] = useState(0);
  const [walk, setWalk] = useState<[number, number] | null>(null);

  const move = (dir: string) => {
    if (!sel || walk) return;
    const [r, c] = sel.split(',').map(Number);
    const [dr, dc] = DIRS[dir];
    const nr = r + dr, nc = c + dc;
    const target = board.tiles[nr]?.[nc];
    const nk = `${nr},${nc}`;
    if (!target || target === 'rock' || board.blocks.includes(nk) || (nr === board.start[0] && nc === board.start[1]) || (nr === board.goal[0] && nc === board.goal[1])) return;
    const blocks = board.blocks.filter((b) => b !== sel);
    let tiles = board.tiles;
    if (target === 'water') {
      // The block sinks flush and freezes into a floor tile.
      tiles = board.tiles.map((row, i) => row.map((t, j) => (i === nr && j === nc ? 'ice' : t)));
      setSel(null);
    } else {
      blocks.push(nk);
      setSel(nk);
    }
    const next = { ...board, tiles, blocks };
    setBoard(next);
    setMoves((m) => m + 1);
    const path = findPath(next);
    if (path) {
      setSel(null);
      path.forEach((p, i) => setTimeout(() => setWalk(p), 250 * i));
      setTimeout(() => onFinish(true, moves + 1 <= 6 ? 5 : 0), 250 * path.length + 400);
    }
  };

  const penguin = walk ?? board.start;
  return (
    <div className="mg mg--ice">
      <div className="mg__stats">
        <span>Moves {moves}</span>
        <button className="btn btn--sm btn--ghost" disabled={!!walk} onClick={() => { setBoard(parse()); setSel(null); setMoves(0); }}>Reset</button>
      </div>
      <div className="ice-grid" style={{ gridTemplateColumns: `repeat(${LEVEL[0].length}, 1fr)` }}>
        {board.tiles.flatMap((row, r) =>
          row.map((t, c) => {
            const k = `${r},${c}`;
            const block = board.blocks.includes(k);
            const isP = penguin[0] === r && penguin[1] === c;
            const isF = board.goal[0] === r && board.goal[1] === c;
            return (
              <button
                key={k}
                className={`ice-cell ice-cell--${t} ${sel === k ? 'is-sel' : ''}`}
                onClick={() => block && !walk && setSel(sel === k ? null : k)}
                aria-label={block ? 'ice block' : t}
              >
                {block && <span className="ice-block" />}
                {isP && <span className="ice-emoji">🐧</span>}
                {isF && !isP && <span className="ice-emoji">🐟</span>}
              </button>
            );
          }),
        )}
      </div>
      <div className="arrows">
        {Object.keys(DIRS).map((d) => (
          <button key={d} className="btn" disabled={!sel || !!walk} onClick={() => move(d)}>{d}</button>
        ))}
      </div>
      <p className="muted small">{sel ? 'Choose a direction to slide the block.' : 'Select an ice block.'}</p>
    </div>
  );
}
