import { useMemo, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { shuffle } from '../game/store';
import { BackdropFade, useOnce } from './kit';

const ART = '/games/europe';
const MAX_MISTAKES = 4;

/** Each chemical and the container that holds it safely, with the supplied icon art. */
const PAIRS = [
  { chem: 'Strong acid', clue: 'Eats through metal', icon: 'acid', box: 'Glass-lined drum', boxIcon: 'glass-drum' },
  { chem: 'Solvent', clue: 'Catches fire easily', icon: 'solvent', box: 'Fireproof sealed can', boxIcon: 'fireproof-can' },
  { chem: 'Radioactive sludge', clue: 'Gives off radiation', icon: 'radioactive', box: 'Lead cask', boxIcon: 'lead-cask' },
  { chem: 'Chlorine gas', clue: 'Escapes as vapour', icon: 'chlorine', box: 'Pressurised cylinder', boxIcon: 'pressure-cylinder' },
  { chem: 'Waste oil', clue: 'Slick, seeps into soil', icon: 'waste-oil', box: 'Bunded steel barrel', boxIcon: 'bunded-barrel' },
  { chem: 'Mercury', clue: 'Heavy, dense metal', icon: 'mercury', box: 'Sealed poly flask', boxIcon: 'poly-flask' },
];

/** Goal: match every chemical to its container. Four mistakes and the spill spreads. */
export function ChemicalMatching({ onFinish }: GameProps) {
  const chems = useMemo(() => shuffle(PAIRS.map((_, i) => i)), []);
  const boxes = useMemo(() => shuffle(PAIRS.map((_, i) => i)), []);
  const [sel, setSel] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [wrong, setWrong] = useState<number | null>(null);
  const mistakesRef = useRef(0);
  const { finish, done } = useOnce(onFinish);

  const choose = (box: number) => {
    if (done.current || sel === null || matched.includes(box)) return;
    if (box === sel) {
      const next = [...matched, box];
      setMatched(next);
      setSel(null);
      if (next.length === PAIRS.length) setTimeout(() => finish(true, Math.max(0, 10 - mistakesRef.current * 3)), 900);
    } else {
      mistakesRef.current += 1;
      setMistakes(mistakesRef.current);
      setWrong(box);
      setTimeout(() => setWrong(null), 400);
      if (mistakesRef.current >= MAX_MISTAKES) setTimeout(() => finish(false), 600);
    }
  };

  return (
    <div className="mg mg--chem">
      {/* Every safe match clears the poisoned ruins a little more. */}
      <BackdropFade src={`${ART}/ruins-bloom.jpg`} amount={matched.length / PAIRS.length} />
      <div className="mg__stats">
        <span>🧪 {matched.length}/{PAIRS.length} contained</span>
        <span className="small">Pick a chemical, then the container that keeps it safe.</span>
        <span className={mistakes >= MAX_MISTAKES - 1 ? 'is-warn' : ''}>mistakes {mistakes}/{MAX_MISTAKES}</span>
      </div>
      <div className="match">
        <div className="match__col">
          <h4>Chemicals</h4>
          {chems.map((i) => (
            <button key={i} className={`match__card ${sel === i ? 'is-sel' : ''} ${matched.includes(i) ? 'is-done' : ''}`} disabled={matched.includes(i)} onClick={() => setSel(i)}>
              <span className="match__icon"><img src={`${ART}/${PAIRS[i].icon}.webp`} alt="" draggable={false} /></span>
              <span>
                <strong>{PAIRS[i].chem}</strong>
                <small>{PAIRS[i].clue}</small>
              </span>
              {matched.includes(i) && <span className="match__tick" aria-label="contained">✓</span>}
            </button>
          ))}
        </div>
        <div className="match__col">
          <h4>Containment</h4>
          {boxes.map((i) => (
            <button key={i} className={`match__card ${matched.includes(i) ? 'is-done' : ''} ${wrong === i ? 'is-wrong' : ''}`} disabled={matched.includes(i) || sel === null} onClick={() => choose(i)}>
              <span className="match__icon"><img src={`${ART}/${PAIRS[i].boxIcon}.webp`} alt="" draggable={false} /></span>
              <strong>{PAIRS[i].box}</strong>
              {matched.includes(i) && <span className="match__tick" aria-label="contained">✓</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
