import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { Iba } from '../components/Iba';
import type { IbaId } from '../game/types';

type Cell = 'grass' | 'rock' | 'soil' | 'sapling' | 'tree';
const COLS = 7;
const ROWS = 4;
const PLOTS = 8;
const PER_PARTNER = 4;

/** Relaxed: no timer, no hearts. Plant saplings on marked soil, water them, watch the forest grow. */
export function PlantForest({ onFinish, partners }: GameProps) {
  const plots = PLOTS + PER_PARTNER * partners.length;
  const rows = ROWS + partners.length;
  const initial = useMemo<Cell[]>(() => {
    const cells: Cell[] = Array.from({ length: COLS * rows }, () => (Math.random() < 0.18 ? 'rock' : 'grass'));
    const free = cells.map((c, i) => (c === 'grass' ? i : -1)).filter((i) => i >= 0).sort(() => Math.random() - 0.5);
    free.slice(0, plots).forEach((i) => (cells[i] = 'soil'));
    return cells;
  }, [plots, rows]);
  // Who grew each tree, for contribution-based rewards.
  const [grower, setGrower] = useState<Record<number, string>>({});
  const [cells, setCells] = useState(initial);
  const [hint, setHint] = useState('Click a marked soil patch to plant.');
  const [finished, setFinished] = useState(false);

  const grown = cells.filter((c) => c === 'tree').length;
  const treesBy = (who: string) => cells.filter((c, i) => c === 'tree' && grower[i] === who).length;
  const mine = treesBy('me');
  const doneRef = useRef(false);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const complete = (next: Cell[], who: Record<number, string>) => {
    if (doneRef.current || next.filter((x) => x === 'tree').length < plots) return;
    doneRef.current = true;
    setFinished(true);
    const share = Object.values(who).filter((g) => g === 'me').length / plots;
    setTimeout(() => finishRef.current(true, 0, share), 900);
  };

  // Simulated partners tend a patch every few seconds: plant soil first, then water saplings.
  const state = useRef({ cells, grower });
  state.current = { cells, grower };
  useEffect(() => {
    const timers = partners.map((id) =>
      setInterval(() => {
        if (doneRef.current) return;
        const { cells: cs, grower: gr } = state.current;
        const sap = cs.findIndex((c, i) => c === 'sapling' && gr[i] === id);
        const target = sap >= 0 ? sap : cs.findIndex((c) => c === 'soil');
        if (target < 0) return;
        const next = cs.map((x, j) => (j === target ? (x === 'soil' ? 'sapling' : 'tree') : x)) as Cell[];
        const who = { ...gr, [target]: id };
        state.current = { cells: next, grower: who };
        setCells(next);
        setGrower(who);
        complete(next, who);
      }, 2800 + Math.random() * 1200),
    );
    return () => timers.forEach(clearInterval);
  }, [partners]); // eslint-disable-line react-hooks/exhaustive-deps

  const click = (i: number) => {
    if (finished) return;
    const c = cells[i];
    if (c === 'soil') {
      const next = cells.map((x, j) => (j === i ? 'sapling' : x)) as Cell[];
      setCells(next);
      setGrower({ ...grower, [i]: 'me' });
      setHint('Planted! Click the sapling to water it.');
    } else if (c === 'sapling' && grower[i] !== 'me' && grower[i]) {
      setHint(`That's ${grower[i]}'s sapling — they'll water it.`);
    } else if (c === 'sapling') {
      const next = cells.map((x, j) => (j === i ? 'tree' : x)) as Cell[];
      const who = { ...grower, [i]: 'me' };
      setCells(next);
      setGrower(who);
      setHint('It grew! 🌳');
      complete(next, who);
    } else if (c === 'rock') setHint('Too rocky to plant here.');
    else if (c === 'grass') setHint('Look for the marked soil patches.');
  };

  return (
    <div className="mg mg--forest">
      <div className="mg__stats">
        <span>🌳 {grown}/{plots}{partners.length > 0 && ` · you ${mine}`}</span>
        <span className="muted">{hint}</span>
      </div>
      {partners.length > 0 && (
        <div className="partners">
          {partners.map((id) => (
            <span key={id} className="partner">
              <Iba id={id as IbaId} size={36} mood="walk" /> {treesBy(id)} 🌳
            </span>
          ))}
        </div>
      )}
      <div className="plots" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
        {cells.map((c, i) => (
          <button key={i} className={`plot plot--${c}`} onClick={() => click(i)} aria-label={c}>
            {c === 'rock' && '🪨'}
            {c === 'soil' && <span className="plot__mark">✚</span>}
            {c === 'sapling' && '🌱'}
            {c === 'tree' && <span className="grow">🌳</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
