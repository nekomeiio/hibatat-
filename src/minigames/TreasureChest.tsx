import { useEffect, useRef, useState } from 'react';
import type { MaterialId } from '../game/types';
import { MATERIALS, MATERIAL_IDS } from '../data/content';

/** Chance that a treasure chest turns up in any one round of a mini-game. */
export const CHEST_CHANCE = 0.05;
/** It appears somewhere between these times into the round… */
const APPEAR_MS: [number, number] = [4000, 20000];
/** …and slips away again if nobody grabs it. */
const STAY_MS = 7000;
const REVEAL_MS = 1800;

const between = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo);

/**
 * A rare treasure chest that pops up over a mini-game. Click it for a random shop material.
 * It sits above the game and swallows its own clicks, so it never interferes with play.
 */
export function TreasureChest({ running, onOpen }: { running: boolean; onOpen: (m: MaterialId) => void }) {
  const [phase, setPhase] = useState<'waiting' | 'shown' | 'opened' | 'gone'>('waiting');
  const [prize, setPrize] = useState<MaterialId | null>(null);
  // Decided once per round: most rounds have no chest at all.
  const lucky = useRef(Math.random() < (import.meta.env.DEV ? ((window as unknown as { __chestChance?: number }).__chestChance ?? CHEST_CHANCE) : CHEST_CHANCE));
  const spot = useRef({ left: 12 + Math.random() * 70, top: 24 + Math.random() * 50 });

  useEffect(() => {
    if (!lucky.current || !running || phase !== 'waiting') return;
    const t = setTimeout(() => setPhase('shown'), between(APPEAR_MS));
    return () => clearTimeout(t);
  }, [running, phase]);
  useEffect(() => {
    if (phase === 'shown') { const t = setTimeout(() => setPhase('gone'), STAY_MS); return () => clearTimeout(t); }
    if (phase === 'opened') { const t = setTimeout(() => setPhase('gone'), REVEAL_MS); return () => clearTimeout(t); }
  }, [phase]);
  // The round ended before anyone found it.
  useEffect(() => { if (!running && phase === 'shown') setPhase('gone'); }, [running, phase]);

  if (phase === 'waiting' || phase === 'gone') return null;
  const open = () => {
    if (phase !== 'shown') return;
    const m = MATERIAL_IDS[Math.floor(Math.random() * MATERIAL_IDS.length)];
    setPrize(m);
    setPhase('opened');
    onOpen(m);
  };
  return (
    <button
      type="button"
      className={`chest ${phase === 'opened' ? 'is-open' : ''}`}
      style={{ left: `${spot.current.left}%`, top: `${spot.current.top}%` }}
      onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); open(); }}
      onClick={(e) => { e.stopPropagation(); if (e.detail === 0) open(); }}
      aria-label={phase === 'opened' && prize ? `Chest opened: ${MATERIALS[prize].name}` : 'Treasure chest! Click to open it'}
    >
      <img src="/games/chest/chest.webp" alt="" draggable={false} />
      {phase === 'opened' && prize && (
        <span className="chest__prize"><span aria-hidden>{MATERIALS[prize].icon}</span> +1 {MATERIALS[prize].name}</span>
      )}
    </button>
  );
}
