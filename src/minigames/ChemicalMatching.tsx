import { useMemo, useState } from 'react';
import type { GameProps } from './Shell';
import { shuffle } from '../game/store';

const PAIRS = [
  { chem: 'Strong acid', clue: 'Eats through metal', icon: '🟢', box: 'Glass-lined drum', boxIcon: '🫙' },
  { chem: 'Solvent', clue: 'Catches fire easily', icon: '🔥', box: 'Fireproof sealed can', boxIcon: '🧯' },
  { chem: 'Radioactive sludge', clue: 'Gives off radiation', icon: '☢️', box: 'Lead cask', boxIcon: '⚫' },
  { chem: 'Chlorine gas', clue: 'Escapes as vapour', icon: '💨', box: 'Pressurised cylinder', boxIcon: '🛢️' },
  { chem: 'Waste oil', clue: 'Slick, seeps into soil', icon: '🛢', box: 'Bunded steel barrel', boxIcon: '🪣' },
  { chem: 'Mercury', clue: 'Heavy, dense metal', icon: '🌡️', box: 'Sealed poly flask', boxIcon: '🧪' },
];

/** Goal-based: no timer, no hearts. Fewer mistakes earn bonus points. */
export function ChemicalMatching({ onFinish }: GameProps) {
  const chems = useMemo(() => shuffle(PAIRS.map((_, i) => i)), []);
  const boxes = useMemo(() => shuffle(PAIRS.map((_, i) => i)), []);
  const [sel, setSel] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [wrong, setWrong] = useState<number | null>(null);

  const choose = (box: number) => {
    if (sel === null || matched.includes(box)) return;
    if (box === sel) {
      const next = [...matched, box];
      setMatched(next);
      setSel(null);
      if (next.length === PAIRS.length) setTimeout(() => onFinish(true, Math.max(0, 10 - mistakes * 3)), 600);
    } else {
      setMistakes((m) => m + 1);
      setWrong(box);
      setTimeout(() => setWrong(null), 400);
    }
  };

  return (
    <div className="mg mg--factory">
      <div className="mg__stats">
        <span>🧪 {matched.length}/{PAIRS.length}</span>
        <span>mistakes {mistakes}</span>
      </div>
      <div className="match">
        <div className="match__col">
          <h4>Chemicals</h4>
          {chems.map((i) => (
            <button
              key={i}
              className={`match__card ${sel === i ? 'is-sel' : ''} ${matched.includes(i) ? 'is-done' : ''}`}
              disabled={matched.includes(i)}
              onClick={() => setSel(i)}
            >
              <span className="match__icon">{PAIRS[i].icon}</span>
              <span>
                <strong>{PAIRS[i].chem}</strong>
                <small>{PAIRS[i].clue}</small>
              </span>
            </button>
          ))}
        </div>
        <div className="match__col">
          <h4>Containment</h4>
          {boxes.map((i) => (
            <button
              key={i}
              className={`match__card ${matched.includes(i) ? 'is-done' : ''} ${wrong === i ? 'is-wrong' : ''}`}
              disabled={matched.includes(i) || sel === null}
              onClick={() => choose(i)}
            >
              <span className="match__icon">{PAIRS[i].boxIcon}</span>
              <strong>{PAIRS[i].box}</strong>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
