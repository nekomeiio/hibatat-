import type { Banner, GameState, Player, ZoneId, ZoneState } from './types';

let seq = 0;
/** Monotonic ids for log lines, chat, requests, trades and banners. */
export const nextId = () => ++seq;

export const log = (s: GameState, text: string, tone: 'info' | 'good' | 'warn' = 'info'): GameState => ({
  ...s,
  log: [...s.log.slice(-40), { id: nextId(), at: s.now, text, tone }],
});

export const system = (s: GameState, text: string): GameState => ({
  ...s,
  chat: [...s.chat.slice(-80), { id: nextId(), at: s.now, from: null, kind: 'system', text }],
});

export const banner = (s: GameState, b: Omit<Banner, 'id' | 'at'>): GameState => ({
  ...s,
  banners: [...s.banners.slice(-3), { ...b, id: nextId(), at: s.now }],
});

export const updatePlayer = (s: GameState, id: string, fn: (p: Player) => Player): GameState => ({
  ...s,
  players: s.players.map((p) => (p.id === id ? fn(p) : p)),
});

export const shuffle = <T,>(arr: T[]) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const between = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo);

export const zoneProgress = (z: ZoneState) => {
  const req = z.tasks.reduce((s, t) => s + t.required, 0);
  const got = z.tasks.reduce((s, t) => s + Math.min(t.contributed, t.required), 0);
  return req === 0 ? 1 : got / req;
};

export const neighbours = (routes: GameState['routes'], zone: ZoneId): ZoneId[] =>
  routes.flatMap(([a, b]) => (a === zone ? [b] : b === zone ? [a] : []));

export const capName = (id: string) => id[0].toUpperCase() + id.slice(1);
/** A name for display: simulated Ibas are marked 🤖; friends playing online are just their name. */
export const ibaLabel = (s: GameState, id: string) => `${capName(id)}${s.players.find((p) => p.id === id)?.isBot ? ' 🤖' : ''}`;

/** After loading a save, keep new ids above every id already in it. */
export const bumpSeq = (n: number) => { seq = Math.max(seq, n); };
