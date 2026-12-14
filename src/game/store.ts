import { createContext, useContext } from 'react';
import type { ChatMessage, CoopSession, GameState, TradeOffer, IbaId, Inventory, MajorEventKind, MaterialId, Player, ZoneId, ZoneState } from './types';
import { ACTIVITIES, IBAS, MATERIAL_IDS, START_ROUTES, ZONE_IDS, ZONES, MATERIALS } from '../data/content';
import {
  COOP_FULL_SHARE, COOP_MAX, HOME_REQUIREMENT, REVIVE_WINDOW_MS, STARTING_HEARTS, STARTING_POINTS, TASK_SCALE,
} from '../data/balance';
import { capName, log, neighbours, nextId, shuffle, system, updatePlayer, zoneProgress } from './helpers';
import { direct, initialDirector, resolveIncident, spawnIncident, startEvent } from './events';
import { capacity, carried, caravanPrice, initialWorld, landingRegion, price, regionCost, shiftStanding, stepWorld, travelCost } from './world';
import { GEAR, MATERIAL_WEIGHT, regionById, type GearId } from '../data/world';
import { ENERGY_REGEN, MAX_ENERGY, REST_REGEN, SEASON_MS } from '../data/balance';

export { neighbours, shuffle, zoneProgress };

export const emptyInventory = (): Inventory =>
  Object.fromEntries(MATERIAL_IDS.map((m) => [m, 0])) as Inventory;

const freshZones = (): Record<ZoneId, ZoneState> =>
  Object.fromEntries(
    ZONE_IDS.map((id) => [
      id,
      { id, reachedFull: false, tasks: ZONES[id].baseTasks.map((t) => ({ ...t, required: t.required * TASK_SCALE, contributed: 0, origin: 'base' as const })) },
    ]),
  ) as Record<ZoneId, ZoneState>;

export const initialState = (): GameState => ({
  screen: 'menu',
  me: null,
  lobbySize: 4,
  players: [],
  zones: freshZones(),
  routes: START_ROUTES,
  activeActivity: null,
  startedAt: null,
  now: Date.now(),
  home: emptyInventory(),
  homeBuilt: false,
  log: [],
  chat: [],
  requests: [],
  trades: [],
  coop: null,
  ...initialDirector(Date.now()),
  banners: [],
  world: initialWorld(Date.now()),
  settings: { sound: true, reducedMotion: false },
});

type Qty = { material: MaterialId; qty: number };

export type Action =
  | { type: 'nav'; screen: GameState['screen'] }
  | { type: 'pick'; iba: IbaId }
  | { type: 'lobbySize'; size: number }
  | { type: 'start'; others: IbaId[] }
  | { type: 'travel'; player: string; zone: ZoneId }
  | { type: 'openActivity'; id: string; coop?: CoopSession }
  | { type: 'closeActivity' }
  | { type: 'activityResult'; player: string; activity: string; success: boolean; bonus?: number; partners?: { id: string; share: number }[]; share?: number }
  | { type: 'buy'; player: string; material: MaterialId }
  | { type: 'buyCaravan'; player: string; material: MaterialId }
  | { type: 'buyGear'; player: string; gear: GearId }
  | { type: 'moveRegion'; player: string; region: string }
  | { type: 'rest'; player: string }
  | { type: 'contribute'; player: string; zone: ZoneId; task: string }
  | { type: 'contributeHome'; player: string; material: MaterialId }
  | { type: 'giveHeart'; from: string; to: string }
  | { type: 'recover'; player: string }
  | { type: 'sendRequest'; player: string; activity: string }
  | { type: 'respondRequest'; request: number; player: string; accept: boolean }
  | { type: 'startCoop'; request: number }
  | { type: 'cancelRequest'; request: number }
  | { type: 'chat'; from: string; kind: ChatMessage['kind']; text: string }
  | { type: 'offerTrade'; from: string; to: string; give: Qty; want: Qty | null }
  | { type: 'respondTrade'; trade: number; accept: boolean }
  | { type: 'dismissBanner'; id: number }
  | { type: 'forceIncident'; zone?: ZoneId }
  | { type: 'forceEvent'; kind: MajorEventKind }
  | { type: 'grantPoints'; player: string; points: number }
  | { type: 'devSkipSeason' }
  | { type: 'devRefill' }
  | { type: 'tick'; now: number }
  | { type: 'settings'; patch: Partial<GameState['settings']> }
  | { type: 'reset' };

// ---- selectors ----

/** A player can contribute to, help or join activities in their own zone or any zone one route away. */
export const canReach = (s: GameState, from: ZoneId, to: ZoneId) =>
  from === to || neighbours(s.routes, from).includes(to);

export const allZonesFull = (s: GameState) => ZONE_IDS.every((z) => s.zones[z].reachedFull);

export const homeComplete = (s: GameState) => MATERIAL_IDS.every((m) => s.home[m] >= HOME_REQUIREMENT[m]);

export const ibaName = (iba: IbaId) => IBAS.find((i) => i.id === iba)!.name;

export const mePlayer = (s: GameState) => s.players.find((p) => !p.isBot);

export const shortage = (s: GameState): MaterialId | null =>
  s.events.active?.kind === 'resourceShift' ? s.events.active.material : null;

export const acceptedBy = (r: GameState['requests'][number]) =>
  Object.entries(r.responses).filter(([, v]) => v === 'accepted').map(([k]) => k);

// ---- helpers ----

const checkFull = (s: GameState, zone: ZoneId): GameState => {
  const z = s.zones[zone];
  if (z.reachedFull || zoneProgress(z) < 1) return s;
  const next = { ...s, zones: { ...s.zones, [zone]: { ...z, reachedFull: true } } };
  const msg = allZonesFull(next)
    ? `${ZONES[zone].name} is fully restored! Every zone has bloomed — the Forever Home can now be built.`
    : `${ZONES[zone].name} reached 100% restoration!`;
  return log(next, msg, 'good');
};

const down = (s: GameState, id: string): GameState => {
  const p = s.players.find((x) => x.id === id)!;
  if (p.hearts > 0 || p.downedAt) return s;
  return log(updatePlayer(s, id, (x) => ({ ...x, downedAt: s.now })), `${ibaName(p.iba)} is downed! Give a heart within 15 s to revive.`, 'warn');
};

const fmtQty = (q: Qty) => `${MATERIALS[q.material].icon}×${q.qty}`;

/** Points for one participant. Solo players always get the full reward. */
function rewardFor(s: GameState, player: string, activity: string, bonus: number, share: number | null): GameState {
  const act = ACTIVITIES.find((x) => x.id === activity)!;
  const full = share === null || share >= COOP_FULL_SHARE;
  const pts = Math.round((act.reward + bonus) * (full ? 1 : 0.5));
  // A flawless timed run grants a heart; relaxed and goal activities only give points.
  const heart = act.timing === 'timed' && bonus >= 10 ? 1 : 0;
  let next = updatePlayer(s, player, (x) => ({ ...x, points: x.points + pts, hearts: x.hearts + heart }));
  // Resource Shift's extra challenge: one emergency unit of the scarce material per player.
  const ev = next.events.active;
  if (ev?.kind === 'resourceShift' && !ev.claimed.includes(player)) {
    next = updatePlayer(next, player, (x) => ({ ...x, inventory: { ...x.inventory, [ev.material]: x.inventory[ev.material] + 1 } }));
    next = { ...next, events: { ...next.events, active: { ...ev, claimed: [...ev.claimed, player] } } };
    if (!next.players.find((p) => p.id === player)!.isBot) next = log(next, `Emergency supply: +1 ${MATERIALS[ev.material].icon} ${MATERIALS[ev.material].name}.`, 'good');
  }
  if (!next.players.find((p) => p.id === player)!.isBot) {
    next = log(next, `${act.name} complete: +${pts} points${full ? '' : ' (half — small share of the work)'}${heart ? ' and +1 💚' : ''}.`, 'good');
  }
  return next;
}

// ---- reducer ----

export function reducer(s: GameState, a: Action): GameState {
  switch (a.type) {
    case 'nav':
      return { ...s, screen: a.screen };
    case 'pick':
      return { ...s, me: a.iba };
    case 'lobbySize':
      return { ...s, lobbySize: Math.max(3, Math.min(6, a.size)) };
    case 'settings':
      return { ...s, settings: { ...s.settings, ...a.patch } };
    case 'reset':
      return { ...initialState(), settings: s.settings, me: s.me };

    case 'start': {
      if (!s.me) return s;
      const others = a.others.filter((i) => i !== s.me).slice(0, s.lobbySize - 1);
      const zones = shuffle(ZONE_IDS);
      const players: Player[] = [s.me, ...others].map((iba, i) => ({
        id: iba,
        iba,
        isBot: iba !== s.me,
        zone: zones[i],
        hearts: STARTING_HEARTS,
        points: STARTING_POINTS,
        inventory: emptyInventory(),
        downedAt: null,
        region: landingRegion(zones[i]),
        energy: MAX_ENERGY,
        gear: [],
        restingUntil: null,
      }));
      const now = Date.now();
      const next: GameState = {
        ...initialState(), settings: s.settings, me: s.me, lobbySize: s.lobbySize,
        players, startedAt: now, now, screen: 'zone', ...initialDirector(now), world: initialWorld(now),
      };
      return log(next, `The Ibas land on Earth! You start in ${ZONES[players[0].zone].name}.`, 'good');
    }

    case 'travel': {
      const p = s.players.find((x) => x.id === a.player);
      if (!p || p.downedAt || p.restingUntil || !neighbours(s.routes, p.zone).includes(a.zone)) return s;
      const cost = travelCost(s, p, a.zone);
      if (p.energy < cost) return p.isBot ? s : log(s, `Too tired to travel (needs ${cost} energy). Make camp to rest.`, 'warn');
      const next = updatePlayer(s, a.player, (x) => ({ ...x, zone: a.zone, region: landingRegion(a.zone), energy: x.energy - cost }));
      return p.isBot ? next : { ...next, screen: 'zone' };
    }

    case 'moveRegion': {
      const p = s.players.find((x) => x.id === a.player);
      if (!p || p.downedAt || p.restingUntil || p.region === a.region || regionById(a.region).zone !== p.zone) return s;
      const cost = regionCost(s, p, a.region);
      if (p.energy < cost) return p.isBot ? s : log(s, `Too tired to go there (needs ${cost} energy). Make camp to rest.`, 'warn');
      return updatePlayer(s, a.player, (x) => ({ ...x, region: a.region, energy: x.energy - cost }));
    }

    case 'rest': {
      const p = s.players.find((x) => x.id === a.player);
      if (!p || p.downedAt || p.energy >= MAX_ENERGY) return s;
      return updatePlayer(s, a.player, (x) => ({ ...x, restingUntil: s.now + ((MAX_ENERGY - x.energy) / REST_REGEN) * 1000 }));
    }

    case 'buyGear': {
      const p = s.players.find((x) => x.id === a.player);
      const g = GEAR[a.gear];
      if (!p || p.gear.includes(a.gear) || p.points < g.price) return s;
      const next = updatePlayer(s, a.player, (x) => ({ ...x, points: x.points - g.price, gear: [...x.gear, a.gear] }));
      return p.isBot ? next : log(next, `New gear: ${g.icon} ${g.name}. ${g.solves}`, 'good');
    }

    case 'buyCaravan': {
      const p = s.players.find((x) => x.id === a.player);
      const c = s.world.caravan;
      const cost = caravanPrice(s, a.material);
      if (!p || c.to || c.zone !== p.zone || !c.goods[a.material] || p.points < cost || carried(p) + MATERIAL_WEIGHT[a.material] > capacity(p)) return s;
      let next = updatePlayer(s, a.player, (x) => ({ ...x, points: x.points - cost, inventory: { ...x.inventory, [a.material]: x.inventory[a.material] + 1 } }));
      const standing = { ...next.world.standing, driftwood: Math.min(100, next.world.standing.driftwood + 3) };
      next = { ...next, world: { ...next.world, standing, caravan: { ...c, goods: { ...c.goods, [a.material]: c.goods[a.material]! - 1 } } } };
      return p.isBot ? next : log(next, `Bought ${MATERIALS[a.material].icon} from the Driftwood Traders.`, 'good');
    }

    case 'openActivity':
      return { ...s, activeActivity: a.id, coop: a.coop ?? null, screen: 'activity' };
    case 'closeActivity':
      return { ...s, activeActivity: null, coop: null, screen: 'zone' };

    case 'activityResult': {
      const act = ACTIVITIES.find((x) => x.id === a.activity)!;
      const group = [{ id: a.player, share: a.partners ? a.share ?? 1 : null }, ...(a.partners ?? [])];
      let next = s;
      if (a.success) {
        for (const g of group) next = rewardFor(next, g.id, a.activity, a.bonus ?? 0, g.share);
        if (a.partners?.length) {
          next = log(next, `Co-op ${act.name} done with ${a.partners.map((p) => capName(p.id)).join(', ')}. Everyone who helped was rewarded.`, 'good');
        }
        return next;
      }
      if (!act.heartOnFail) return s;
      for (const g of group) {
        next = updatePlayer(next, g.id, (x) => ({ ...x, hearts: Math.max(0, x.hearts - 1) }));
        if (!next.players.find((p) => p.id === g.id)!.isBot) next = log(next, `${act.name} failed: −1 💚.`, 'warn');
        next = down(next, g.id);
      }
      return next;
    }

    case 'buy': {
      const cost = price(s, a.material);
      const p = s.players.find((x) => x.id === a.player);
      if (!p || p.points < cost || shortage(s) === a.material || s.world.stock[a.material] < 1) return s;
      if (carried(p) + MATERIAL_WEIGHT[a.material] > capacity(p)) return p.isBot ? s : log(s, 'Your pack is full. Contribute or trade some materials first.', 'warn');
      const next = updatePlayer(s, a.player, (x) => ({
        ...x, points: x.points - cost, inventory: { ...x.inventory, [a.material]: x.inventory[a.material] + 1 },
      }));
      return { ...next, world: { ...next.world, stock: { ...next.world.stock, [a.material]: next.world.stock[a.material] - 1 } } };
    }

    case 'contribute': {
      const p = s.players.find((x) => x.id === a.player);
      const z = s.zones[a.zone];
      const t = z.tasks.find((x) => x.id === a.task);
      if (!p || !t || t.contributed >= t.required || p.inventory[t.material] < 1 || !canReach(s, p.zone, a.zone)) return s;
      let next = updatePlayer(s, a.player, (x) => ({ ...x, inventory: { ...x.inventory, [t.material]: x.inventory[t.material] - 1 } }));
      next = {
        ...next,
        zones: { ...next.zones, [a.zone]: { ...z, tasks: z.tasks.map((x) => (x.id === t.id ? { ...x, contributed: x.contributed + 1 } : x)) } },
      };
      next = log(next, `${ibaName(p.iba)} added ${MATERIALS[t.material].icon} to “${t.label}” in ${ZONES[a.zone].name}.`);
      return resolveIncident(checkFull(shiftStanding(next, t.material), a.zone), a.zone);
    }

    case 'contributeHome': {
      const p = s.players.find((x) => x.id === a.player);
      if (!p || !allZonesFull(s) || p.inventory[a.material] < 1 || s.home[a.material] >= HOME_REQUIREMENT[a.material]) return s;
      let next = updatePlayer(s, a.player, (x) => ({ ...x, inventory: { ...x.inventory, [a.material]: x.inventory[a.material] - 1 } }));
      next = { ...next, home: { ...next.home, [a.material]: next.home[a.material] + 1 } };
      next = log(next, `${ibaName(p.iba)} added ${MATERIALS[a.material].icon} to the Forever Home.`, 'good');
      if (homeComplete(next)) next = { ...next, homeBuilt: true, screen: 'end' };
      return next;
    }

    case 'giveHeart': {
      const from = s.players.find((x) => x.id === a.from);
      const to = s.players.find((x) => x.id === a.to);
      if (!from || !to || !to.downedAt || from.downedAt || from.hearts < 1) return s;
      let next = updatePlayer(s, a.from, (x) => ({ ...x, hearts: x.hearts - 1 }));
      next = updatePlayer(next, a.to, (x) => ({ ...x, hearts: 1, downedAt: null }));
      next = log(next, `${ibaName(from.iba)} gave a heart to revive ${ibaName(to.iba)}! 💚`, 'good');
      return down(next, a.from);
    }

    case 'recover':
      return log(updatePlayer(s, a.player, (x) => ({ ...x, hearts: 1, downedAt: null })), `${capName(a.player)} recovered.`, 'good');

    // ---- Phase 3: activity requests ----

    case 'sendRequest': {
      const p = s.players.find((x) => x.id === a.player);
      const act = ACTIVITIES.find((x) => x.id === a.activity);
      if (!p || !act?.coop || act.zone !== p.zone || p.downedAt) return s;
      // One open request per player.
      const requests = s.requests.map((r) => (r.from === p.id && r.status === 'open' ? { ...r, status: 'closed' as const } : r));
      const req = { id: nextId(), from: p.id, activity: act.id, zone: p.zone, createdAt: s.now, responses: {}, status: 'open' as const };
      const next = { ...s, requests: [...requests.slice(-20), req] };
      return {
        ...next,
        chat: [...next.chat.slice(-80), { id: nextId(), at: s.now, from: p.id, kind: 'help', text: `Activity Request: ${act.name} in ${ZONES[p.zone].name} — join me?`, zone: p.zone }],
      };
    }

    case 'respondRequest': {
      const r = s.requests.find((x) => x.id === a.request);
      const p = s.players.find((x) => x.id === a.player);
      if (!r || !p || r.status === 'closed' || r.from === p.id || r.responses[p.id] || p.downedAt) return s;
      if (a.accept && (!canReach(s, p.zone, r.zone) || acceptedBy(r).length + 1 >= COOP_MAX)) return s;
      const updated = { ...r, responses: { ...r.responses, [p.id]: a.accept ? ('accepted' as const) : ('declined' as const) } };
      let next: GameState = { ...s, requests: s.requests.map((x) => (x.id === r.id ? updated : x)) };
      const act = ACTIVITIES.find((x) => x.id === r.activity)!;
      if (!p.isBot && a.accept) {
        // You join a simulated host's activity: walk over (if needed) and start together.
        next = updatePlayer(next, p.id, (x) => ({ ...x, zone: r.zone, region: act.region, restingUntil: null }));
        next = { ...next, requests: next.requests.map((x) => (x.id === r.id ? { ...x, status: 'started' } : x)) };
        next = log(next, `You joined ${capName(r.from)} for ${act.name}.`, 'good');
        return { ...next, activeActivity: act.id, coop: { activity: act.id, partners: [r.from, ...acceptedBy(r)] }, screen: 'activity' };
      }
      const host = next.players.find((x) => x.id === r.from)!;
      if (!host.isBot) next = log(next, `${capName(p.id)} ${a.accept ? 'accepted' : 'declined'} your request for ${act.name}.`, a.accept ? 'good' : 'info');
      return next;
    }

    case 'startCoop': {
      const r = s.requests.find((x) => x.id === a.request);
      if (!r || r.status !== 'open') return s;
      const partners = acceptedBy(r).filter((id) => {
        const p = s.players.find((x) => x.id === id);
        return p && !p.downedAt && canReach(s, p.zone, r.zone);
      });
      if (!partners.length) return s;
      // Partners make their way to the activity.
      let next: GameState = { ...s, requests: s.requests.map((x) => (x.id === r.id ? { ...x, status: 'started' } : x)) };
      const region = ACTIVITIES.find((x) => x.id === r.activity)!.region;
      for (const id of partners) next = updatePlayer(next, id, (p) => ({ ...p, zone: r.zone, region }));
      return { ...next, activeActivity: r.activity, coop: { activity: r.activity, partners }, screen: 'activity' };
    }

    case 'cancelRequest':
      return { ...s, requests: s.requests.map((x) => (x.id === a.request ? { ...x, status: 'closed' } : x)) };

    // ---- Phase 3: communication and trading ----

    case 'chat': {
      const p = s.players.find((x) => x.id === a.from);
      const text = a.text.trim().slice(0, 200);
      if (!p || !text) return s;
      return { ...s, chat: [...s.chat.slice(-80), { id: nextId(), at: s.now, from: p.id, kind: a.kind, text, zone: p.zone }] };
    }

    case 'offerTrade': {
      const from = s.players.find((x) => x.id === a.from);
      const to = s.players.find((x) => x.id === a.to);
      if (!from || !to || from === to || a.give.qty < 1 || from.inventory[a.give.material] < a.give.qty || (a.want && a.want.qty < 1)) return s;
      const offer = { id: nextId(), from: from.id, to: to.id, give: a.give, want: a.want, createdAt: s.now, status: 'open' as const };
      const desc = a.want ? `offers ${fmtQty(a.give)} for ${fmtQty(a.want)}` : `wants to gift ${fmtQty(a.give)}`;
      return system({ ...s, trades: [...s.trades.slice(-20), offer] }, `Trading request: ${capName(from.id)} ${desc} to ${capName(to.id)}.`);
    }

    case 'respondTrade': {
      const t = s.trades.find((x) => x.id === a.trade);
      if (!t || t.status !== 'open') return s;
      const set = (status: TradeOffer['status'], next: GameState) => ({ ...next, trades: next.trades.map((x) => (x.id === t.id ? { ...x, status } : x)) });
      if (!a.accept) return system(set('declined', s), `${capName(t.to)} declined ${capName(t.from)}'s trade.`);
      const from = s.players.find((x) => x.id === t.from)!;
      const to = s.players.find((x) => x.id === t.to)!;
      if (from.inventory[t.give.material] < t.give.qty || (t.want && to.inventory[t.want.material] < t.want.qty)) {
        return system(set('failed', s), `Trade between ${capName(t.from)} and ${capName(t.to)} fell through — not enough materials.`);
      }
      const move = (st: GameState, giver: string, taker: string, q: Qty) => {
        st = updatePlayer(st, giver, (x) => ({ ...x, inventory: { ...x.inventory, [q.material]: x.inventory[q.material] - q.qty } }));
        return updatePlayer(st, taker, (x) => ({ ...x, inventory: { ...x.inventory, [q.material]: x.inventory[q.material] + q.qty } }));
      };
      let next = move(s, t.from, t.to, t.give);
      if (t.want) next = move(next, t.to, t.from, t.want);
      next = system(set('accepted', next), `Resource exchange: ${capName(t.from)} → ${capName(t.to)} ${fmtQty(t.give)}${t.want ? `, ${capName(t.to)} → ${capName(t.from)} ${fmtQty(t.want)}` : ' (gift)'}.`);
      return log(next, `Resource exchange between ${capName(t.from)} and ${capName(t.to)} complete.`, 'good');
    }

    // ---- Phase 4 ----

    case 'dismissBanner':
      return { ...s, banners: s.banners.filter((b) => b.id !== a.id) };
    case 'forceIncident':
      return spawnIncident(s, a.zone);
    case 'forceEvent':
      return startEvent(s, a.kind);
    case 'devSkipSeason':
      return s.startedAt ? { ...s, startedAt: s.startedAt - SEASON_MS, world: { ...s.world, ecoAt: s.now } } : s;
    case 'devRefill':
      return {
        ...s,
        players: s.players.map((p) => ({ ...p, energy: MAX_ENERGY })),
        world: { ...s.world, stock: Object.fromEntries(MATERIAL_IDS.map((m) => [m, 12])) as GameState['world']['stock'] },
      };
    case 'grantPoints':
      return updatePlayer(s, a.player, (x) => ({ ...x, points: x.points + a.points }));

    case 'tick': {
      const dt = Math.max(0, Math.min(5, (a.now - s.now) / 1000));
      const players = s.players.map((p) => {
        const resting = p.restingUntil !== null;
        const energy = Math.min(MAX_ENERGY, p.energy + dt * (resting ? REST_REGEN : ENERGY_REGEN));
        return { ...p, energy, restingUntil: resting && energy < MAX_ENERGY ? p.restingUntil : null };
      });
      return direct(stepWorld({ ...s, now: a.now, players }));
    }
  }
}

export const reviveWindowLeft = (s: GameState, p: Player) =>
  p.downedAt ? Math.max(0, REVIVE_WINDOW_MS - (s.now - p.downedAt)) : 0;

export const GameCtx = createContext<{ state: GameState; dispatch: (a: Action) => void } | null>(null);

export const useGame = () => {
  const ctx = useContext(GameCtx);
  if (!ctx) throw new Error('useGame outside provider');
  return ctx;
};
