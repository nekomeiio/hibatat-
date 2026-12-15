import type { GameState } from './types';
import { bumpSeq } from './helpers';

// Progress lives in this browser's storage, so closing or reloading never loses cleared games,
// saved regions, points or tasks. Storage can be unavailable (private windows), so every access is guarded.

const KEY = 'hibatat-save-v1';
/** Any number in this range is a wall-clock timestamp (ms). */
const IS_TIME = (n: number) => n > 1e12 && n < 1e13;

type Saved = { v: 1; state: GameState };

export function saveGame(s: GameState) {
  if (!s.startedAt || s.screen === 'menu') return;
  try {
    if (s.screen === 'end') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ v: 1, state: s } satisfies Saved));
  } catch { /* storage unavailable: play on without saving */ }
}

export function hasSave() {
  try { return !!localStorage.getItem(KEY); } catch { return false; }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ }
}

/** Walk the saved state: move every timestamp forward by the time away, and note the largest id. */
function revive(v: unknown, shift: number, ids: { max: number }, key = ''): unknown {
  if (typeof v === 'number') {
    if (key === 'id' && v > ids.max) ids.max = v;
    return IS_TIME(v) ? v + shift : v;
  }
  if (Array.isArray(v)) return v.map((x) => revive(x, shift, ids));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x, shift, ids, k)]));
  return v;
}

/**
 * The saved game, with the clock paused while you were away: task timers, cooldowns and events
 * resume where they were rather than all expiring at once.
 */
export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Saved;
    if (saved.v !== 1 || !saved.state?.startedAt) return null;
    const ids = { max: 0 };
    const s = revive(saved.state, Date.now() - saved.state.now, ids) as GameState;
    bumpSeq(ids.max);
    // Come back to the zone, not into the middle of a mini-game.
    const screen = s.screen === 'activity' ? 'zone' : s.screen;
    return { ...s, screen, activeActivity: null, coop: null, banners: [], gamble: { ...s.gamble, offerAt: null } };
  } catch {
    return null;
  }
}
