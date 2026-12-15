import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { BackdropFade } from './kit';
import { CARD_FACES, OCEANIA_ART, cardSrc } from './oceaniaArt';

/** Memory: find the pairs among 16 face-down cards. Six wrong pairs in a row and the seedlings wilt. */
const MAX_WRONG_STREAK = 6;
const FLIP_BACK_MS = 900;
/** After the last pair, the forest finishes growing in before the result shows. */
const WIN_FADE_MS = 3000;
/** At the start every card is shown face up for a moment, then they all flip over. */
const PEEK_MS = 1000;

type Card = { id: number; face: string };
/** A readable name for a card face, for screen readers ("kiwi-bird" → "kiwi bird"). */
const faceName = (f: string) => f.replace(/^card-/, '').replace(/[-_]/g, ' ');

export function PlantForest({ onFinish }: GameProps) {
  const cards = useMemo<Card[]>(() => {
    const deck = [...CARD_FACES, ...CARD_FACES].map((face, i) => ({ id: i, face }));
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    return deck;
  }, []);
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [streak, setStreak] = useState(0);
  const [misses, setMisses] = useState(0);
  const [won, setWon] = useState(false);
  const [peek, setPeek] = useState(true);
  const lock = useRef(true);
  useEffect(() => {
    const t = setTimeout(() => { setPeek(false); lock.current = false; }, PEEK_MS);
    return () => clearTimeout(t);
  }, []);
  const done = useRef(false);

  const flip = (c: Card) => {
    if (done.current || lock.current || open.includes(c.id) || matched.includes(c.face)) return;
    const next = [...open, c.id];
    setOpen(next);
    if (next.length < 2) return;
    const [a, b] = next.map((id) => cards.find((x) => x.id === id)!);
    lock.current = true;
    if (a.face === b.face) {
      // A pair stays face up.
      const m = [...matched, a.face];
      setTimeout(() => {
        setMatched(m); setOpen([]); setStreak(0); lock.current = false;
        if (m.length === CARD_FACES.length) {
          done.current = true; setWon(true);
          setTimeout(() => onFinish(true, Math.max(0, 10 - misses * 2)), WIN_FADE_MS);
        }
      }, 350);
    } else {
      // Wrong: let them look, then both flip back over.
      const s = streak + 1;
      setTimeout(() => {
        setOpen([]); setStreak(s); setMisses((x) => x + 1); lock.current = false;
        if (s >= MAX_WRONG_STREAK) { done.current = true; setTimeout(() => onFinish(false), 500); }
      }, FLIP_BACK_MS);
    }
  };

  const grown = matched.length / CARD_FACES.length;
  return (
    <div className="mg mg--oceania">
      {/* The cleared land greens a little with every pair, then fully once you win. */}
      <BackdropFade src={`${OCEANIA_ART}/forest.jpg`} amount={won ? 1 : grown * 0.6} />
      <div className="mg__stats">
        <span>🌱 {matched.length}/{CARD_FACES.length} pairs</span>
        <span className="small" aria-live="polite">{peek ? 'Memorise the cards…' : 'Flip two cards. A match stays up; a miss flips back.'}</span>
        <span className={streak >= MAX_WRONG_STREAK - 2 ? 'is-warn' : ''}>wrong in a row {streak}/{MAX_WRONG_STREAK}</span>
      </div>
      <div className="memory">
        {cards.map((c, i) => {
          const up = peek || open.includes(c.id) || matched.includes(c.face);
          return (
            <button key={c.id} className={`mcard ${up ? 'is-up' : ''} ${matched.includes(c.face) ? 'is-matched' : ''}`} onClick={() => flip(c)} aria-label={`Card ${i + 1}: ${matched.includes(c.face) ? `${faceName(c.face)}, matched` : up ? faceName(c.face) : 'face down'}`} disabled={matched.includes(c.face)}>
              <span className="mcard__inner">
                <img className="mcard__back" src={`${OCEANIA_ART}/card-back.webp`} alt="" draggable={false} />
                <img className="mcard__face" src={cardSrc(c.face)} alt="" draggable={false} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
