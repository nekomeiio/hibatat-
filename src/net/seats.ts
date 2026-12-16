import type { GameState, IbaId, LogEntry } from '../game/types';
import { globalTick, personalTick, reducer, type Action } from '../game/store';
import { GAMBLE_FIRST_MS } from '../data/balance';
import { ZONES, ZONE_IDS } from '../data/content';
import { log } from '../game/helpers';

/**
 * Online play: the host's browser runs the one shared world. Each friend who joined by invite link has a
 * "seat": the parts of the game that are theirs alone (their screen, the continent they chose, their
 * Double or Nothing offer, SOS help, notifications). Their actions run against the shared world seen
 * through their seat, so every rule works for them exactly as it does for the host.
 */
export const SEAT_KEYS = ['me', 'screen', 'activeActivity', 'coop', 'banners', 'lockedZone', 'gamble', 'helping'] as const;
export type Seat = Pick<GameState, (typeof SEAT_KEYS)[number]>;

export type Root = {
  game: GameState;
  /** Friends playing in this game, by Iba. */
  seats: Record<string, Seat>;
  /** Friends waiting in the lobby before launch. */
  lobby: IbaId[];
};

export type RootAction =
  | { type: 'local'; a: Action }
  | { type: 'remote'; from: string; a: Action }
  | { type: 'join'; iba: IbaId }
  | { type: 'leave'; iba: IbaId };

export const pickSeat = (s: GameState): Seat => Object.fromEntries(SEAT_KEYS.map((k) => [k, s[k]])) as Seat;
/** The world as one player sees it. */
export const withSeat = (g: GameState, seat: Seat): GameState => ({ ...g, ...seat });

const newSeat = (iba: IbaId, now: number): Seat => ({
  me: iba, screen: 'map', activeActivity: null, coop: null, banners: [], lockedZone: null,
  gamble: { offerAt: null, nextAt: now + GAMBLE_FIRST_MS, result: null }, helping: null,
});

/** Actions a friend may send. Starting, loading or resetting the game is the host's call. */
const GUEST_ACTIONS = new Set<Action['type']>([
  'nav', 'travel', 'openActivity', 'closeActivity', 'activityResult', 'buy', 'moveRegion', 'rest', 'contribute', 'giveHeart', 'recover',
  'sendRequest', 'respondRequest', 'startCoop', 'cancelRequest', 'chat', 'offerTrade', 'barter', 'acceptBarter', 'closeBarter',
  'gamble', 'sendSos', 'answerSos', 'returnHome', 'respondTrade', 'dismissBanner', 'openChest',
]);
/** Screens a friend can be on (menus before the game are their own, not the host's). */
const GUEST_SCREENS = new Set<GameState['screen']>(['map', 'zone', 'activity', 'guide', 'howto', 'settings']);

/** A friend can only act as themselves. */
function allowed(a: Action, from: string) {
  if (!GUEST_ACTIONS.has(a.type)) return false;
  if (a.type === 'nav' && !GUEST_SCREENS.has(a.screen)) return false;
  const who = a as { player?: string; from?: string };
  return (who.player === undefined || who.player === from) && (who.from === undefined || who.from === from);
}

/** Who did this? Lines it writes to the log belong to them ("You…"); a simulated Iba's lines are news for everyone. */
function actorOf(g: GameState, a: Action): string | null {
  // A simulated Iba helping on an SOS, or accepting a request: the news is for the player who asked.
  if (a.type === 'sosHelp') return g.sos.find((x) => x.id === a.id)?.from ?? null;
  const req = a.type === 'respondRequest' ? g.requests.find((x) => x.id === a.request) : null;
  if (req && g.players.find((x) => x.id === (a as { player: string }).player)?.isBot) return req.from;
  const id = (a as { player?: string; from?: string }).player ?? (a as { from?: string }).from ?? g.me;
  const p = g.players.find((x) => x.id === id);
  return p && !p.isBot ? p.id : null;
}

/** Mark the log lines added since `before` as belonging to `who`. */
function tagLogs(before: GameState, after: GameState, who: string | null): GameState {
  if (!who) return after;
  const seen = new Set(before.log.map((l) => l.id));
  if (after.log.every((l) => seen.has(l.id))) return after;
  return { ...after, log: after.log.map((l): LogEntry => (seen.has(l.id) || l.who ? l : { ...l, who })) };
}

/** After any step: a region newly saved is news for everyone, and the end of the game reaches every player. */
function settle(before: Root, r: Root): Root {
  let { game, seats } = r;
  if (Object.keys(seats).length) {
    for (const z of ZONE_IDS) {
      if (game.zones[z].reachedFull && !before.game.zones[z].reachedFull) game = log(game, `🎉 ${ZONES[z].name} has been saved!`, 'good');
    }
  }
  if (game.endReason) {
    seats = Object.fromEntries(Object.entries(seats).map(([k, s]) => [k, s.screen === 'end' ? s : { ...s, screen: 'end', activeActivity: null, coop: null }]));
  }
  return game === r.game && seats === r.seats ? r : { ...r, game, seats };
}

export const initialRoot = (game: GameState): Root => ({ game, seats: {}, lobby: [] });

export function rootReducer(r: Root, ra: RootAction): Root {
  switch (ra.type) {
    case 'local': {
      const a = ra.a;
      const g = r.game;
      if (a.type === 'tick') {
        // The shared world moves once; then each player's own clocks and offers.
        const world = globalTick(g, a.now);
        const news = world.banners.filter((b) => !g.banners.some((x) => x.id === b.id));
        let game = tagLogs(world, personalTick(world, g.now, a.now), g.me);
        const seats: Record<string, Seat> = {};
        for (const [id, seat] of Object.entries(r.seats)) {
          const view = withSeat(game, { ...seat, banners: [...seat.banners, ...news].slice(-4) });
          const next = tagLogs(view, personalTick(view, g.now, a.now), id);
          game = { ...next, ...pickSeat(game) };
          seats[id] = pickSeat(next);
        }
        return settle(r, { ...r, game, seats });
      }
      if (a.type === 'start') {
        const game = reducer(g, { ...a, humans: r.lobby });
        const seats = Object.fromEntries(r.lobby.filter((id) => game.players.some((p) => p.id === id)).map((id) => [id, newSeat(id, game.now)]));
        return { game, seats, lobby: [] };
      }
      if (a.type === 'pick' && r.lobby.includes(a.iba)) return r;
      // Starting over (a new game or a saved one) ends the online session's game for everyone.
      if (a.type === 'reset' || a.type === 'load') return { ...r, game: reducer(g, a), seats: {}, lobby: a.type === 'reset' ? r.lobby : [] };
      return settle(r, { ...r, game: tagLogs(g, reducer(g, a), actorOf(g, a)) });
    }
    case 'remote': {
      const seat = r.seats[ra.from];
      if (!seat || !allowed(ra.a, ra.from)) return r;
      const view = withSeat(r.game, seat);
      const next = tagLogs(view, reducer(view, ra.a), ra.from);
      return settle(r, { ...r, game: { ...next, ...pickSeat(r.game) }, seats: { ...r.seats, [ra.from]: pickSeat(next) } });
    }
    case 'join': {
      const g = r.game;
      if (!g.startedAt) {
        if (r.lobby.includes(ra.iba) || ra.iba === g.me || r.lobby.length >= 5) return r;
        const lobby = [...r.lobby, ra.iba];
        return { ...r, lobby, game: { ...g, lobbySize: Math.max(g.lobbySize, lobby.length + 1) } };
      }
      // Mid-game: take over a simulated Iba's place.
      const p = g.players.find((x) => x.id === ra.iba);
      if (!p || !p.isBot || g.endReason) return r;
      const game = log({ ...g, players: g.players.map((x) => (x.id === ra.iba ? { ...x, isBot: false } : x)) }, `A friend joined as ${ra.iba[0].toUpperCase()}${ra.iba.slice(1)}!`, 'good');
      return { ...r, game, seats: { ...r.seats, [ra.iba]: newSeat(ra.iba, g.now) } };
    }
    case 'leave': {
      const g = r.game;
      if (r.lobby.includes(ra.iba)) return { ...r, lobby: r.lobby.filter((x) => x !== ra.iba) };
      if (!r.seats[ra.iba]) return r;
      const { [ra.iba]: _gone, ...seats } = r.seats;
      // A simulated Iba carries on in their place.
      const game = log({ ...g, players: g.players.map((x) => (x.id === ra.iba ? { ...x, isBot: true } : x)) }, `${ra.iba[0].toUpperCase()}${ra.iba.slice(1)}'s player left — a simulated Iba takes over.`, 'info');
      return { ...r, game, seats };
    }
  }
}

/** Which Ibas a friend opening the link can play as right now. */
export function openIbas(r: Root, all: IbaId[]): IbaId[] {
  const g = r.game;
  if (!g.startedAt) return r.lobby.length >= 5 ? [] : all.filter((i) => i !== g.me && !r.lobby.includes(i));
  if (g.endReason) return [];
  return g.players.filter((p) => p.isBot && !r.seats[p.id]).map((p) => p.id as IbaId);
}
