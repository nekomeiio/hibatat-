import { useEffect, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { Iba } from '../components/Iba';
import type { IbaId } from '../game/types';
import { Timer, useCountdown } from './useCountdown';

type Bin = 'glass' | 'paper' | 'plastic' | 'metal';
const BINS: { id: Bin; label: string; color: string }[] = [
  { id: 'glass', label: 'Glass', color: '#5fb7a0' },
  { id: 'paper', label: 'Paper', color: '#5d8fd6' },
  { id: 'plastic', label: 'Plastic', color: '#f2c14e' },
  { id: 'metal', label: 'Metal', color: '#9aa3ad' },
];

const ITEMS: { icon: string; name: string; bin: Bin }[] = [
  { icon: '🍾', name: 'Glass bottle', bin: 'glass' },
  { icon: '🫙', name: 'Jam jar', bin: 'glass' },
  { icon: '🥛', name: 'Milk glass', bin: 'glass' },
  { icon: '📰', name: 'Newspaper', bin: 'paper' },
  { icon: '📦', name: 'Cardboard box', bin: 'paper' },
  { icon: '✉️', name: 'Envelope', bin: 'paper' },
  { icon: '🧴', name: 'Shampoo bottle', bin: 'plastic' },
  { icon: '🥤', name: 'Plastic cup', bin: 'plastic' },
  { icon: '🛍️', name: 'Plastic bag', bin: 'plastic' },
  { icon: '🥫', name: 'Tin can', bin: 'metal' },
  { icon: '🔩', name: 'Bolt', bin: 'metal' },
  { icon: '🔑', name: 'Old key', bin: 'metal' },
];

const GOAL = 15;
/** Each co-op partner adds this many items to the shared objective. */
const PER_PARTNER = 8;
const TIME = 45;
const randomItem = () => ITEMS[Math.floor(Math.random() * ITEMS.length)];

export function WasteSorting({ onFinish, partners }: GameProps) {
  const goal = GOAL + PER_PARTNER * partners.length;
  const [item, setItem] = useState(randomItem);
  const [sorted, setSorted] = useState(0);
  const [helped, setHelped] = useState<Record<string, number>>({});
  const total = sorted + Object.values(helped).reduce((a, b) => a + b, 0);
  const totalRef = useRef(total);
  totalRef.current = total;
  const [mistakes, setMistakes] = useState(0);
  const [shake, setShake] = useState<Bin | null>(null);
  const [toss, setToss] = useState<Bin | null>(null);
  const done = useRef(false);

  const left = useCountdown(TIME, () => {
    if (!done.current) {
      done.current = true;
      onFinish(false);
    }
  });

  const drop = (bin: Bin) => {
    if (done.current) return;
    if (bin === item.bin) {
      setToss(bin);
      setTimeout(() => setToss(null), 250);
      const n = sorted + 1;
      setSorted(n);
      if (total + 1 >= goal) {
        done.current = true;
        onFinish(true, mistakes === 0 ? 10 : 0, n / (total + 1));
        return;
      }
      setItem(randomItem());
    } else {
      setMistakes((m) => m + 1);
      setShake(bin);
      setTimeout(() => setShake(null), 350);
    }
  };

  // Simulated partners sort at their own steady pace at the neighbouring bins.
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const sortedRef = useRef(sorted);
  sortedRef.current = sorted;
  useEffect(() => {
    const timers = partners.map((id) => {
      const step = () => {
        if (done.current) return;
        setHelped((h) => ({ ...h, [id]: (h[id] ?? 0) + 1 }));
        if (totalRef.current + 1 >= goal) {
          done.current = true;
          finishRef.current(true, 0, sortedRef.current / (totalRef.current + 1));
        }
      };
      return setInterval(step, 2600 + Math.random() * 1000);
    });
    return () => timers.forEach(clearInterval);
  }, [partners, goal]);

  const dropRef = useRef(drop);
  dropRef.current = drop;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const i = Number(e.key) - 1;
      if (i >= 0 && i < BINS.length) dropRef.current(BINS[i].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="mg mg--city">
      <Timer left={left} total={TIME} />
      <div className="mg__stats">
        <span>♻️ {total}/{goal}{partners.length > 0 && ` · you ${sorted}`}</span>
        <span>❌ mistakes {mistakes}</span>
      </div>
      {partners.length > 0 && (
        <div className="partners">
          {partners.map((id) => (
            <span key={id} className="partner">
              <Iba id={id as IbaId} size={36} mood="walk" /> {helped[id] ?? 0}
            </span>
          ))}
        </div>
      )}
      <div
        className="sort-item"
        draggable
        onDragStart={(e) => e.dataTransfer.setData('text/plain', item.bin)}
        key={sorted}
      >
        <span className="sort-item__icon">{item.icon}</span>
        <span>{item.name}</span>
      </div>
      <div className="bins">
        {BINS.map((b, i) => (
          <button
            key={b.id}
            className={`bin ${shake === b.id ? 'bin--shake' : ''} ${toss === b.id ? 'bin--toss' : ''}`}
            style={{ ['--bin' as string]: b.color }}
            onClick={() => drop(b.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              drop(b.id);
            }}
          >
            <span className="bin__lid" />
            <strong>{b.label}</strong>
            <kbd>{i + 1}</kbd>
          </button>
        ))}
      </div>
    </div>
  );
}
