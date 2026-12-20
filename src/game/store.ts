import { createContext, useContext } from 'react';
import type { ChatMessage, CoopSession, GameState, TradeOffer, IbaId, Inventory, MajorEventKind, MaterialId, Player, ZoneId, ZoneState } from './types';
import { ACTIVITIES, IBAS, IBA_ROLE, MATERIAL_IDS, ROLES, START_ROUTES, ZONE_IDS, ZONES, MATERIALS, taskLimitS } from '../data/content';
import {
  GAMBLE_ANSWER_MS, GAMBLE_FIRST_MS, GAMBLE_GAP_MS, SOS_BOT_HELP, SOS_TTL_MS,
  COOP_FULL_SHARE, COOP_MAX, MATERIAL_PRICE, ROLE_PER_UNIT, ROLE_PER_WIN, ROLE_SHARE, ROLE_TARGET, SESSION_TARGET_MS, REVIVE_WINDOW_MS, SHOP_ROLL_MS, SHOP_SLOTS, STARTING_HEARTS, STARTING_POINTS, TASKS_PER_ZONE,
} from '../data/balance';
import { banner, between, capName, log, neighbours, nextId, shuffle, system, updatePlayer, zoneProgress } from './helpers';
import { direct, initialDirector, resolveIncident, spawnIncident, startEvent } from './events';
import { capacity, carried, initialWorld, landingRegion, price, regionCost, stepWorld, travelCost } from './world';
import { MATERIAL_WEIGHT, regionById } from '../data/world';
import { MAX_ENERGY, REST_REGEN, SEASON_MS } from '../data/balance';
import { musicPref } from './music';
import { clickPref } from './sfx';

export { neighbours, shuffle, zoneProgress };

export const emptyInventory = (): Inventory =>
  Object.fromEntries(MATERIAL_IDS.map((m) => [m, 0])) as Inventory;

const newTask = (t: ZoneDefTask) => ({ ...t, contributed: 0, origin: 'base' as const, limitS: taskLimitS(t), deadline: null });
type ZoneDefTask = (typeof ZONES)[ZoneId]['tasks'][number];

/** Each continent draws a few tasks at random from its pool. */
const freshZones = (): Record<ZoneId, ZoneState> =>
  Object.fromEntries(
    ZONE_IDS.map((id) => [id, { id, reachedFull: false, tasks: shuffle(ZONES[id].tasks).slice(0, TASKS_PER_ZONE).map(newTask) }]),
  ) as Record<ZoneId, ZoneState>;

/** Three random materials for the shop window. */
const rollShop = (now: number): GameState['shop'] => ({ offer: shuffle(MATERIAL_IDS).slice(0, SHOP_SLOTS), nextAt: now + SHOP_ROLL_MS });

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
  homeBuilt: false,
  endReason: null,
  log: [],
  chat: [],
  requests: [],
  trades: [],
  coop: null,
  ...initialDirector(Date.now()),
  banners: [],
  cleared: [],
  lockedZone: null,
  shop: rollShop(Date.now()),
  gamble: { offerAt: null, nextAt: Date.now() + GAMBLE_FIRST_MS, result: null },
  sos: [],
  helping: null,
  world: initialWorld(Date.now()),
  settings: { sound: true, reducedMotion: false, music: musicPref(), clicks: clickPref() },
});

type Qty = { material: MaterialId; qty: number };
type SosCallStatus = GameState['sos'][number]['status'];

export type Action =
  | { type: 'nav'; screen: GameState['screen'] }
  | { type: 'pick'; iba: IbaId }
  | { type: 'lobbySize'; size: number }
  | { type: 'start'; others: IbaId[]; humans?: IbaId[] }
  | { type: 'travel'; player: string; zone: ZoneId }
  | { type: 'openActivity'; id: string; coop?: CoopSession }
  | { type: 'closeActivity' }
  | { type: 'activityResult'; player: string; activity: string; success: boolean; bonus?: number; partners?: { id: string; share: number }[]; share?: number }
  | { type: 'buy'; player: string; material: MaterialId }
  | { type: 'moveRegion'; player: string; region: string }
  | { type: 'rest'; player: string }
  | { type: 'contribute'; player: string; zone: ZoneId; task: string }
  | { type: 'giveHeart'; from: string; to: string }
  | { type: 'recover'; player: string }
  | { type: 'sendRequest'; player: string; activity: string }
  | { type: 'respondRequest'; request: number; player: string; accept: boolean }
  | { type: 'startCoop'; request: number }
  | { type: 'cancelRequest'; request: number }
  | { type: 'chat'; from: string; kind: ChatMessage['kind']; text: string }
  | { type: 'offerTrade'; from: string; to: string; give: Qty; want: Qty | null; points?: number }
  | { type: 'barter'; from: string; need: MaterialId; give: MaterialId | null }
  | { type: 'acceptBarter'; msg: number; player: string }
  | { type: 'closeBarter'; msg: number }
  | { type: 'gamble'; accept: boolean }
  | { type: 'sendSos'; from: string; to: string }
  | { type: 'answerSos'; id: number; accept: boolean }
  | { type: 'sosHelp'; id: number }
  | { type: 'returnHome' }
  | { type: 'respondTrade'; trade: number; accept: boolean }
  | { type: 'dismissBanner'; id: number }
  | { type: 'forceIncident'; zone?: ZoneId }
  | { type: 'forceEvent'; kind: MajorEventKind }
  | { type: 'grantPoints'; player: string; points: number }
  | { type: 'devSkipSeason' }
  | { type: 'devRefill' }
  | { type: 'tick'; now: number }
  | { type: 'settings'; patch: Partial<GameState['settings']> }
  | { type: 'reset' }
  | { type: 'openChest'; player: string; material: MaterialId }
  | { type: 'endGame'; reason: 'time' | 'downed' }
  | { type: 'load'; state: GameState };

// ---- selectors ----

/** A player can contribute to, help or join activities in their own zone or any zone one route away. */
export const canReach = (s: GameState, from: ZoneId, to: ZoneId) =>
  from === to || neighbours(s.routes, from).includes(to);

export const allZonesFull = (s: GameState) => ZONE_IDS.every((z) => s.zones[z].reachedFull);


export const ibaName = (iba: IbaId) => IBAS.find((i) => i.id === iba)!.name;

/** You: the Iba whose screen this is (in an online game, each player's own). */
export const mePlayer = (s: GameState) => s.players.find((p) => p.id === s.me);

export const shortage = (s: GameState): MaterialId | null =>
  s.events.active?.kind === 'resourceShift' ? s.events.active.material : null;

/** Mini-games in a region the player hasn't completed yet. Regions without games count as clear. */
/** The mini-games in a zone the player hasn't won yet. A zone with none left is completed. */
export const openInZone = (s: GameState, zone: ZoneId) =>
  ACTIVITIES.filter((a) => a.zone === zone && !s.cleared.includes(a.id));
/** Continent tasks (not incidents) still to finish. */
export const tasksLeft = (s: GameState, zone: ZoneId) =>
  s.zones[zone].tasks.filter((t) => t.origin === 'base' && t.contributed < t.required);
/** The task whose clock is running: the first unfinished one. */
export const activeTask = (s: GameState, zone: ZoneId) => tasksLeft(s, zone)[0] ?? null;
/** Saved: every mini-game won and every continent task done. Only then can you leave it. Once saved, always saved. */
export const zoneSaved = (s: GameState, zone: ZoneId) =>
  s.zones[zone].reachedFull || (openInZone(s, zone).length === 0 && tasksLeft(s, zone).length === 0);

/**
 * A region's completion, 0–1: each mini-game and each continent task is one equal step (a task counts
 * partly as materials go in). Incidents are extra work and don't pull a saved region back down.
 */
export const regionProgress = (s: GameState, zone: ZoneId) => {
  if (zoneSaved(s, zone)) return 1;
  const games = ACTIVITIES.filter((a) => a.zone === zone);
  const tasks = s.zones[zone].tasks.filter((t) => t.origin === 'base');
  const steps = games.length + tasks.length;
  const done = games.filter((a) => s.cleared.includes(a.id)).length + tasks.reduce((n, t) => n + Math.min(1, t.contributed / t.required), 0);
  return steps ? done / steps : 1;
};
/** Steps (mini-games won + continent tasks completed) finished in a region: one grown tree each in its scene. */
export const stepsDone = (s: GameState, zone: ZoneId) =>
  ACTIVITIES.filter((a) => a.zone === zone && s.cleared.includes(a.id)).length
  + s.zones[zone].tasks.filter((t) => t.origin === 'base' && t.contributed >= t.required).length;
/** Whole percent for display: never shows 100 until it really is complete, never 99 once it is. */
export const pct = (p: number) => (p >= 1 ? 100 : Math.min(99, Math.floor(p * 100)));
/** The resource an Iba collects, and how far they are towards their personal goal (0–1). */
export const roleOf = (p: Player) => ROLES[IBA_ROLE[p.iba]];
export const roleProgress = (p: Player) => Math.min(1, (p.collected ?? 0) / ROLE_TARGET);
/** Group progress from the roles: every Iba's share counts equally. */
export const teamProgress = (s: GameState) => (s.players.length ? s.players.reduce((n, p) => n + roleProgress(p), 0) / s.players.length : 0);
export const rolesFull = (s: GameState) => s.players.every((p) => roleProgress(p) >= 1);
/**
 * Earth health, the one shared meter: half the six regions' games and tasks, half what every Iba has
 * collected for their role. 100% means the habitat is fully restored.
 */
export const earthProgress = (s: GameState) => {
  if (s.endReason === 'restored') return 1;
  const regions = ZONE_IDS.reduce((n, z) => n + regionProgress(s, z), 0) / ZONE_IDS.length;
  return regions * (1 - ROLE_SHARE) + teamProgress(s) * ROLE_SHARE;
};
/** Steps (games + tasks) still to do in a region. */
export const stepsLeft = (s: GameState, zone: ZoneId) => (zoneSaved(s, zone) ? 0 : openInZone(s, zone).length + tasksLeft(s, zone).length);
/** How long an Iba who answered your SOS sticks around to play alongside you. */
export const SOS_STAY_MS = 5 * 60_000;
/**
 * The Iba who answered your SOS and is here with you now, if any. They join your mini-games
 * automatically until your region is saved, they leave, or their stay is up.
 */
export const sosHelper = (s: GameState): string | null => {
  const me = mePlayer(s);
  if (!me) return null;
  const c = [...s.sos].reverse().find((x) => x.from === me.id && (x.status === 'accepted' || x.status === 'done'));
  const bot = c && s.players.find((p) => p.id === c.to);
  if (!c || !bot || bot.downedAt || bot.zone !== me.zone || c.zone !== me.zone || s.now - c.at > SOS_STAY_MS || zoneSaved(s, c.zone)) return null;
  return bot.id;
};

/** You're on a continent you chose (or helping on one) that isn't finished: the globe stays closed. */
export const stuckOnContinent = (s: GameState) => !!s.lockedZone && !zoneSaved(s, s.lockedZone);

/** Whether you may travel to a zone: free until you choose a continent, then only once it's saved. */
export const lockedOut = (s: GameState, zone: ZoneId) => !!s.lockedZone && s.lockedZone !== zone && s.helping?.zone !== zone;

export const acceptedBy = (r: GameState['requests'][number]) =>
  Object.entries(r.responses).filter(([, v]) => v === 'accepted').map(([k]) => k);

// ---- helpers ----

/** Points and a heart for saving a region, once. */
export const REGION_REWARD = 50;

/**
 * Record every region whose mini-games and continent tasks are all done. This is permanent: a saved
 * region stays at 100% and never has to be replayed, whatever incidents or task swaps happen later.
 */
const settleRegions = (s: GameState): GameState => {
  let next = s;
  for (const z of ZONE_IDS) {
    if (next.zones[z].reachedFull || openInZone(next, z).length || tasksLeft(next, z).length) continue;
    next = { ...next, zones: { ...next.zones, [z]: { ...next.zones[z], reachedFull: true } } };
    const me = mePlayer(next);
    if (me) next = updatePlayer(next, me.id, (x) => ({ ...x, points: x.points + REGION_REWARD, hearts: x.hearts + 1 }));
    next = banner(next, { kind: 'season', title: `${ZONES[z].name} saved!`, body: `All its mini-games and tasks are done. +${REGION_REWARD} points and +1 💚. You're free to travel to the next continent.` });
    next = log(next, `${ZONES[z].name} saved: 100%. +${REGION_REWARD} points, +1 💚.`, 'good');
  }
  if (allZonesFull(next) && !allZonesFull(s) && !rolesFull(next)) {
    const left = next.players.filter((p) => roleProgress(p) < 1).map((p) => `${capName(p.id)} ${roleOf(p).icon}`).join(', ');
    next = log(next, `Every region is saved! Earth reaches 100% once every Iba has filled their role — still collecting: ${left}.`, 'good');
  }
  return checkRestored(next);
};
/** Earth 100% restored — every region saved and every Iba's role filled: straight to the celebration. */
const checkRestored = (s: GameState): GameState =>
  allZonesFull(s) && rolesFull(s) && !s.homeBuilt
    ? log({ ...s, homeBuilt: true, endReason: 'restored', screen: 'end', activeActivity: null, coop: null }, 'Every region is saved and every Iba has done their part — Earth is 100% restored!', 'good')
    : s;
/** An Iba collects some of their role's resource; it adds straight to the shared Earth health. */
const collect = (s: GameState, id: string, n: number): GameState => {
  const p = s.players.find((x) => x.id === id);
  if (!p || n <= 0) return s;
  const before = p.collected ?? 0;
  let next = updatePlayer(s, id, (x) => ({ ...x, collected: before + n }));
  if (before < ROLE_TARGET && before + n >= ROLE_TARGET) {
    const r = roleOf(p);
    next = log(next, p.id === s.me ? `You've collected all your ${r.icon} ${r.name}! Your part of the restoration is done.` : `${capName(p.id)} has collected all their ${r.icon} ${r.name}.`, 'good');
  }
  return checkRestored(next);
};
const checkFull = (s: GameState, _zone?: ZoneId): GameState => settleRegions(s);

const down = (s: GameState, id: string): GameState => {
  const p = s.players.find((x) => x.id === id)!;
  if (p.hearts > 0 || p.downedAt) return s;
  return log(updatePlayer(s, id, (x) => ({ ...x, downedAt: s.now })), `${ibaName(p.iba)} is downed! Give a heart within 15 s to revive.`, 'warn');
};

/** Choose a continent: you stay until it's saved. */
const lockIn = (s: GameState, zone: ZoneId): GameState => {
  if (s.lockedZone || zoneSaved(s, zone)) return s;
  return armTasks(log({ ...s, lockedZone: zone }, `You chose ${ZONES[zone].name}. Win its mini-games and finish its tasks before you move on.`, 'info'));
};

/** Start the clock on the chosen continent's current task, and release you once it's saved. */
const armTasks = (s: GameState): GameState => {
  s = settleRegions(s);
  const z = s.lockedZone;
  if (!z) return s;
  if (zoneSaved(s, z)) return { ...s, lockedZone: null, helping: null };
  const t = activeTask(s, z);
  if (!t || t.deadline) return s;
  return { ...s, zones: { ...s.zones, [z]: { ...s.zones[z], tasks: s.zones[z].tasks.map((x) => (x.id === t.id ? { ...x, deadline: s.now + (x.limitS ?? 120) * 1000 } : x)) } } };
};

/** A task ran out of time: −1 heart, and a different task from the pool takes its place. */
const expireTasks = (s: GameState): GameState => {
  const z = s.lockedZone;
  const me = mePlayer(s);
  const t = z && activeTask(s, z);
  // Away answering an SOS: your own continent's clock is paused.
  const end = t && t.deadline;
  if (!z || !me || !t || !end || s.helping || s.now < end) return s;
  const used = s.zones[z].tasks.map((x) => x.id);
  const fresh = shuffle(ZONES[z].tasks.filter((x) => !used.includes(x.id)))[0];
  // A different task from the pool takes its place (or the same one starts over if the pool is used up).
  const swap = newTask(fresh ?? ZONES[z].tasks.find((x) => x.id === t.id)!);
  let next: GameState = { ...s, zones: { ...s.zones, [z]: { ...s.zones[z], tasks: s.zones[z].tasks.map((x) => (x.id === t.id ? swap : x)) } } };
  next = updatePlayer(next, me.id, (x) => ({ ...x, hearts: Math.max(0, x.hearts - 1) }));
  next = banner(next, { kind: 'incident', title: 'Out of time', body: `“${t.label}” wasn't finished in time: −1 💚. New task: ${swap.label}.` });
  next = log(next, `Time's up on “${t.label}”: −1 💚. New task: ${swap.label}.`, 'warn');
  return armTasks(down(next, me.id));
};

/** Back from an SOS: the paused task clock picks up where it left off. */
const goHome = (s: GameState): GameState => {
  const h = s.helping, z = s.lockedZone, me = mePlayer(s);
  if (!h || !me) return s;
  let next: GameState = { ...s, helping: null, sos: s.sos.map((x) => (x.id === h.sos ? { ...x, status: 'done' } : x)) };
  if (z) {
    const away = s.now - h.since;
    next = { ...next, zones: { ...next.zones, [z]: { ...next.zones[z], tasks: next.zones[z].tasks.map((t) => (t.deadline ? { ...t, deadline: t.deadline + away } : t)) } } };
    next = updatePlayer(next, me.id, (x) => ({ ...x, zone: z, region: landingRegion(z), restingUntil: null }));
    next = log(next, `Back in ${ZONES[z].name} — your task clock is running again.`, 'info');
  }
  return next.screen === 'activity' ? next : { ...next, screen: 'zone' };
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
  next = collect(next, player, full ? ROLE_PER_WIN : Math.ceil(ROLE_PER_WIN / 2));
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

/** Simulated Ibas start with a few random materials, so there's something to barter. */
const botStart = (): Inventory => {
  const inv = emptyInventory();
  for (let i = 0; i < 4; i++) inv[MATERIAL_IDS[Math.floor(Math.random() * MATERIAL_IDS.length)]] += 1;
  return inv;
};

// ---- reducer ----

export function reducer(s: GameState, a: Action): GameState {
  switch (a.type) {
    case 'nav': {
      const me = mePlayer(s);
      // On a continent you've chosen, there's no going back to the globe until its games and tasks are done.
      if (a.screen === 'map' && stuckOnContinent(s)) return { ...s, screen: 'zone' };
      // Entering a continent's games is choosing it.
      return a.screen === 'zone' && me ? lockIn({ ...s, screen: a.screen }, me.zone) : { ...s, screen: a.screen };
    }
    case 'pick':
      return { ...s, me: a.iba };
    case 'lobbySize':
      return { ...s, lobbySize: Math.max(3, Math.min(6, a.size)) };
    case 'settings':
      return { ...s, settings: { ...s.settings, ...a.patch } };
    case 'reset':
      return { ...initialState(), settings: s.settings, me: s.me };
    case 'load': {
      // Saves from before Shifting Earth and the Great Exchange were removed: drop those events and restore the routes.
      const ev = a.state.events.active as { kind: string } | null;
      const events = { ...a.state.events, queue: ['resourceShift' as const], active: ev && ev.kind !== 'resourceShift' ? null : a.state.events.active };
      const routes = ev && ev.kind !== 'resourceShift' ? START_ROUTES : a.state.routes;
      // Friends from an online game aren't here any more: simulated Ibas take over their places.
      const players = a.state.players.map((p) => (p.id === a.state.me ? p : { ...p, isBot: true }));
      // A saved game also brings back any region completion it hadn't recorded yet.
      return armTasks({ ...a.state, players, events, routes, settings: s.settings, now: Date.now() });
    }

    case 'start': {
      if (!s.me) return s;
      // Friends who joined by invite link come first; simulated Ibas fill the remaining pods.
      const humans = (a.humans ?? []).filter((i) => i !== s.me);
      const others = [...humans, ...a.others.filter((i) => i !== s.me && !humans.includes(i))].slice(0, Math.max(s.lobbySize, humans.length + 1) - 1);
      const zones = shuffle(ZONE_IDS);
      const players: Player[] = [s.me, ...others].map((iba, i) => ({
        id: iba,
        iba,
        isBot: iba !== s.me && !humans.includes(iba),
        zone: zones[i],
        hearts: STARTING_HEARTS,
        points: STARTING_POINTS,
        inventory: emptyInventory(),
        downedAt: null,
        region: landingRegion(zones[i]),
        energy: MAX_ENERGY,
        restingUntil: null,
        collected: 0,
      }));
      const now = Date.now();
      const next: GameState = {
        ...initialState(), settings: s.settings, me: s.me, lobbySize: s.lobbySize,
        players: players.map((p) => (p.isBot ? { ...p, inventory: botStart() } : p)),
        startedAt: now, now, screen: 'map', ...initialDirector(now), world: initialWorld(now), shop: rollShop(now),
        gamble: { offerAt: null, nextAt: now + GAMBLE_FIRST_MS, result: null },
      };
      const role = roleOf(players[0]);
      return log(log(next, `The Ibas land on Earth! You start in ${ZONES[players[0].zone].name}.`, 'good'),
        `Your role: ${role.icon} ${role.name}. Collect ${role.does.replace(/^Collects /, '')} — win mini-games and add materials. Your progress matters: together, you restore the ecosystem.`, 'good');
    }

    case 'travel': {
      const p = s.players.find((x) => x.id === a.player);
      if (!p || p.downedAt || p.restingUntil || a.zone === p.zone) return s;
      if (!p.isBot && s.helping && a.zone === s.lockedZone) return goHome(s);
      if (!p.isBot && lockedOut(s, a.zone)) return log(s, `You chose ${ZONES[s.lockedZone!].name} — finish its games and tasks before leaving.`, 'warn');
      const cost = travelCost(s, p, a.zone);
      if (!Number.isFinite(cost)) return s;
      if (p.energy < cost) return p.isBot ? s : log(s, `Too tired to travel (needs ${cost} energy). Make camp to rest.`, 'warn');
      const next = updatePlayer(s, a.player, (x) => ({ ...x, zone: a.zone, region: landingRegion(a.zone), energy: x.energy - cost }));
      return p.isBot ? next : lockIn({ ...next, screen: 'zone' }, a.zone);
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

    case 'openActivity':
      // Ignore ids that are no longer in the game (e.g. a request left over from a removed mini-game).
      if (!ACTIVITIES.some((x) => x.id === a.id)) return s;
      {
        // Your SOS helper plays alongside you, every time you start or replay a game.
        const helper = a.coop ? null : sosHelper(s);
        const coop = a.coop ?? (helper ? { activity: a.id, partners: [helper] } : null);
        return { ...s, activeActivity: a.id, coop, screen: 'activity' };
      }
    case 'closeActivity':
      return { ...s, activeActivity: null, coop: null, screen: 'zone' };

    case 'activityResult': {
      if (!ACTIVITIES.some((x) => x.id === a.activity)) return s;
      const act = ACTIVITIES.find((x) => x.id === a.activity)!;
      const group = [{ id: a.player, share: a.partners ? a.share ?? 1 : null }, ...(a.partners ?? [])];
      let next = s;
      if (a.success) {
        // Remember the player's own wins so regions can show what's left to clear.
        if (!s.players.find((p) => p.id === a.player)?.isBot && !next.cleared.includes(a.activity)) next = { ...next, cleared: [...next.cleared, a.activity] };
        for (const g of group) next = rewardFor(next, g.id, a.activity, a.bonus ?? 0, g.share);
        if (a.partners?.length) {
          next = log(next, `Co-op ${act.name} done with ${a.partners.map((p) => capName(p.id)).join(', ')}. Everyone who helped was rewarded.`, 'good');
        }
        // Winning on a continent you came to help also lifts the Iba who called you.
        const h = s.helping, call = h && s.sos.find((x) => x.id === h.sos);
        if (call && act.zone === h.zone && !s.players.find((p) => p.id === a.player)?.isBot) {
          const bonus = Math.round(act.reward / 2);
          next = updatePlayer(next, call.from, (x) => ({ ...x, points: x.points + bonus, hearts: x.downedAt ? 1 : x.hearts, downedAt: null }));
          next = log(next, `You helped ${capName(call.from)}: they get +${bonus} points${s.players.find((p) => p.id === call.from)?.downedAt ? ' and are back on their feet' : ''}.`, 'good');
        }
        return armTasks(next);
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
      // You can only buy what's in today's shop window; other Ibas have their own shops.
      if (!p.isBot && !s.shop.offer.includes(a.material)) return s;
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
      // Continent tasks are yours to complete: they only fill when you give the materials. Other Ibas help with incidents.
      if (p.isBot && t.origin === 'base') return s;
      let next = updatePlayer(s, a.player, (x) => ({ ...x, inventory: { ...x.inventory, [t.material]: x.inventory[t.material] - 1 } }));
      next = {
        ...next,
        zones: { ...next.zones, [a.zone]: { ...z, tasks: z.tasks.map((x) => (x.id === t.id ? { ...x, contributed: x.contributed + 1 } : x)) } },
      };
      next = log(next, `${ibaName(p.iba)} added ${MATERIALS[t.material].icon} to “${t.label}” in ${ZONES[a.zone].name}.`);
      next = collect(next, a.player, ROLE_PER_UNIT);
      return armTasks(resolveIncident(checkFull(next, a.zone), a.zone));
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
      if (a.accept && !p.isBot && lockedOut(s, r.zone)) return log(s, `You can't leave ${ZONES[s.lockedZone!].name} until it's saved.`, 'warn');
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
      const offer = { id: nextId(), from: from.id, to: to.id, give: a.give, want: a.want, points: a.points, createdAt: s.now, status: 'open' as const };
      const desc = a.want ? `offers ${fmtQty(a.give)} for ${fmtQty(a.want)}` : a.points ? `offers ${fmtQty(a.give)} for ${a.points} points` : `wants to gift ${fmtQty(a.give)}`;
      return system({ ...s, trades: [...s.trades.slice(-20), offer] }, `Trading request: ${capName(from.id)} ${desc} to ${capName(to.id)}.`);
    }

    case 'respondTrade': {
      const t = s.trades.find((x) => x.id === a.trade);
      if (!t || t.status !== 'open') return s;
      const set = (status: TradeOffer['status'], next: GameState) => ({ ...next, trades: next.trades.map((x) => (x.id === t.id ? { ...x, status } : x)) });
      if (!a.accept) return system(set('declined', s), `${capName(t.to)} declined ${capName(t.from)}'s trade.`);
      const from = s.players.find((x) => x.id === t.from)!;
      const to = s.players.find((x) => x.id === t.to)!;
      if (from.inventory[t.give.material] < t.give.qty || (t.want && to.inventory[t.want.material] < t.want.qty) || to.points < (t.points ?? 0)) {
        return system(set('failed', s), `Trade between ${capName(t.from)} and ${capName(t.to)} fell through — not enough materials.`);
      }
      const move = (st: GameState, giver: string, taker: string, q: Qty) => {
        st = updatePlayer(st, giver, (x) => ({ ...x, inventory: { ...x.inventory, [q.material]: x.inventory[q.material] - q.qty } }));
        return updatePlayer(st, taker, (x) => ({ ...x, inventory: { ...x.inventory, [q.material]: x.inventory[q.material] + q.qty } }));
      };
      let next = move(s, t.from, t.to, t.give);
      if (t.want) next = move(next, t.to, t.from, t.want);
      if (t.points) {
        next = updatePlayer(next, t.to, (x) => ({ ...x, points: x.points - t.points! }));
        next = updatePlayer(next, t.from, (x) => ({ ...x, points: x.points + t.points! }));
      }
      next = system(set('accepted', next), `Resource exchange: ${capName(t.from)} → ${capName(t.to)} ${fmtQty(t.give)}${t.want ? `, ${capName(t.to)} → ${capName(t.from)} ${fmtQty(t.want)}` : t.points ? ` for ${t.points} points` : ' (gift)'}.`);
      return log(next, `Resource exchange between ${capName(t.from)} and ${capName(t.to)} complete.`, 'good');
    }

    case 'barter': {
      const p = s.players.find((x) => x.id === a.from);
      if (!p || a.need === a.give || (a.give && p.inventory[a.give] < 1)) return s;
      const points = a.give ? 0 : MATERIAL_PRICE[a.need];
      const text = `Looking for ${MATERIALS[a.need].icon} ${MATERIALS[a.need].name} — ${a.give ? `can swap ${MATERIALS[a.give].icon} ${MATERIALS[a.give].name}` : `can pay ${points} points`}.`;
      // One open ask per player.
      const chat = s.chat.map((c) => (c.from === p.id && c.barter?.open ? { ...c, barter: { ...c.barter, open: false } } : c));
      return { ...s, chat: [...chat.slice(-80), { id: nextId(), at: s.now, from: p.id, kind: 'barter', text, zone: p.zone, barter: { need: a.need, give: a.give, points, open: true } }] };
    }

    case 'closeBarter':
      return { ...s, chat: s.chat.map((c) => (c.id === a.msg && c.barter ? { ...c, barter: { ...c.barter, open: false } } : c)) };

    case 'acceptBarter': {
      // Answering someone else's ask: hand over what they need, get their side straight away.
      const m = s.chat.find((c) => c.id === a.msg);
      const b = m?.barter;
      const asker = s.players.find((x) => x.id === m?.from);
      const p = s.players.find((x) => x.id === a.player);
      if (!m || !b?.open || !asker || !p || asker === p || p.inventory[b.need] < 1) return s;
      if (b.give ? asker.inventory[b.give] < 1 : asker.points < b.points) return system({ ...s, chat: s.chat.map((c) => (c.id === m.id ? { ...c, barter: { ...b, open: false } } : c)) }, `${capName(asker.id)} can't cover that swap any more.`);
      let next = updatePlayer(s, p.id, (x) => ({ ...x, inventory: { ...x.inventory, [b.need]: x.inventory[b.need] - 1, ...(b.give ? { [b.give]: x.inventory[b.give] + 1 } : {}) }, points: x.points + (b.give ? 0 : b.points) }));
      next = updatePlayer(next, asker.id, (x) => ({ ...x, inventory: { ...x.inventory, [b.need]: x.inventory[b.need] + 1, ...(b.give ? { [b.give]: x.inventory[b.give] - 1 } : {}) }, points: x.points - (b.give ? 0 : b.points) }));
      next = { ...next, chat: next.chat.map((c) => (c.id === m.id ? { ...c, barter: { ...b, open: false } } : c)) };
      return system(next, `Barter: ${capName(p.id)} → ${capName(asker.id)} ${MATERIALS[b.need].icon}, ${capName(asker.id)} → ${capName(p.id)} ${b.give ? MATERIALS[b.give].icon : `${b.points} points`}.`);
    }

    case 'gamble': {
      const me = mePlayer(s);
      if (!me || s.gamble.offerAt === null) return s;
      const nextAt = s.now + between(GAMBLE_GAP_MS);
      if (!a.accept) return log({ ...s, gamble: { offerAt: null, nextAt, result: null } }, 'You passed on Double or Nothing and kept your points.', 'info');
      const win = Math.random() < 0.5;
      const before = me.points;
      const next = updatePlayer({ ...s, gamble: { offerAt: null, nextAt, result: { win, before, at: s.now } } }, me.id, (x) => ({ ...x, points: win ? x.points * 2 : 0 }));
      return log(next, win ? `Double or Nothing: you won! ${before} → ${before * 2} points.` : `Double or Nothing: you lost all ${before} points.`, win ? 'good' : 'warn');
    }

    case 'sendSos': {
      const from = s.players.find((x) => x.id === a.from);
      const to = s.players.find((x) => x.id === a.to);
      // One open call per Iba.
      if (!from || !to || from === to || s.sos.some((x) => x.from === from.id && (x.status === 'open' || x.status === 'accepted'))) return s;
      const call = { id: nextId(), from: from.id, to: to.id, zone: from.zone, at: s.now, status: 'open' as const, helpLeft: SOS_BOT_HELP };
      return system({ ...s, sos: [...s.sos.slice(-20), call] }, `🆘 ${capName(from.id)} sent an SOS to ${capName(to.id)} from ${ZONES[from.zone].name}.`);
    }

    case 'answerSos': {
      const c = s.sos.find((x) => x.id === a.id);
      if (!c || c.status !== 'open') return s;
      const to = s.players.find((x) => x.id === c.to)!;
      const set = (st: GameState, status: SosCallStatus) => ({ ...st, sos: st.sos.map((x) => (x.id === c.id ? { ...x, status } : x)) });
      if (!a.accept) return system(set(s, 'declined'), `${capName(c.to)} can't come to ${capName(c.from)}'s SOS right now.`);
      if (to.downedAt) return s;
      let next = set(s, 'accepted');
      if (to.isBot) {
        next = updatePlayer(next, to.id, (x) => ({ ...x, zone: c.zone, region: landingRegion(c.zone), restingUntil: null }));
        return system(next, `🆘 ${capName(to.id)} is on the way to help ${capName(c.from)} in ${ZONES[c.zone].name}.`);
      }
      // You answer: leave right away — even mid-game — and your own continent's clock pauses. No heart is lost.
      const midGame = s.screen === 'activity';
      if (s.helping) next = goHome(next);
      next = updatePlayer(next, to.id, (x) => ({ ...x, zone: c.zone, region: landingRegion(c.zone), restingUntil: null }));
      if (s.lockedZone && c.zone !== s.lockedZone) next = { ...next, helping: { sos: c.id, zone: c.zone, since: s.now } };
      next = { ...next, activeActivity: null, coop: null, screen: 'zone' };
      next = log(next, `You answered ${capName(c.from)}'s SOS in ${ZONES[c.zone].name}.${midGame ? ' You left your game midway — no heart lost.' : ''}${next.helping ? ' Your task clock is paused while you help.' : ''}`, 'good');
      return lockIn(next, c.zone);
    }

    case 'sosHelp': {
      // A simulated helper does one useful thing on your continent: revive you, or give to the current task.
      const c = s.sos.find((x) => x.id === a.id);
      const bot = c && s.players.find((x) => x.id === c.to);
      // Whoever called for help (in an online game, not necessarily the host).
      const me = c && s.players.find((x) => x.id === c.from);
      if (!c || c.status !== 'accepted' || !bot || !me || bot.zone !== c.zone || c.helpLeft < 1) return s;
      let next: GameState = { ...s, sos: s.sos.map((x) => (x.id === c.id ? { ...x, helpLeft: x.helpLeft - 1, status: x.helpLeft - 1 < 1 ? 'done' : x.status } : x)) };
      if (me.downedAt) {
        next = updatePlayer(next, me.id, (x) => ({ ...x, hearts: 1, downedAt: null }));
        return log(next, `${capName(bot.id)} answered your SOS and revived you! 💚`, 'good');
      }
      const t = activeTask(next, c.zone) ?? next.zones[c.zone].tasks.find((x) => x.contributed < x.required);
      if (!t) return next;
      // It brings you one (from its pack, its own shop, or as a favour) — you still give it to the task yourself.
      next = updatePlayer(next, bot.id, (x) => x.inventory[t.material] > 0
        ? { ...x, inventory: { ...x.inventory, [t.material]: x.inventory[t.material] - 1 } }
        : { ...x, points: Math.max(0, x.points - MATERIAL_PRICE[t.material]) });
      next = updatePlayer(next, me.id, (x) => ({ ...x, inventory: { ...x.inventory, [t.material]: x.inventory[t.material] + 1 } }));
      return log(next, `${capName(bot.id)} answered your SOS and brought you 1 ${MATERIALS[t.material].icon} ${MATERIALS[t.material].name} — give it to “${t.label}”.`, 'good');
    }

    case 'returnHome':
      return goHome(s);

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

    case 'openChest': {
      // A treasure chest found mid-game: one material into your pack, or its worth in coins if the pack is full.
      const p = s.players.find((x) => x.id === a.player);
      if (!p) return s;
      const m = MATERIALS[a.material];
      if (carried(p) + MATERIAL_WEIGHT[a.material] > capacity(p)) {
        const coins = MATERIAL_PRICE[a.material];
        return log(updatePlayer(s, p.id, (x) => ({ ...x, points: x.points + coins })), `Treasure chest! Your pack was full, so the ${m.icon} ${m.name} became ${coins} coins.`, 'good');
      }
      return log(updatePlayer(s, p.id, (x) => ({ ...x, inventory: { ...x.inventory, [a.material]: x.inventory[a.material] + 1 } })), `Treasure chest! +1 ${m.icon} ${m.name}.`, 'good');
    }

    case 'endGame':
      if (s.screen === 'end' || !s.startedAt) return s;
      return log({ ...s, endReason: a.reason, screen: 'end', activeActivity: null, coop: null }, a.reason === 'time' ? "Time's up — the 20-minute session is over." : 'Every Iba was downed.', 'warn');

    case 'tick':
      return personalTick(globalTick(s, a.now), s.now, a.now);
  }
}

/**
 * The shared part of a clock tick: the session clock, energy, the shop, the living world, events and SOS expiry.
 * In an online game this runs once, on the host.
 */
export function globalTick(s: GameState, now: number): GameState {
  // The session lasts SESSION_TARGET_MS: when the clock reaches it, the game ends with the final scene.
  if (s.startedAt && s.screen !== 'end' && now - s.startedAt >= SESSION_TARGET_MS) return reducer({ ...s, now }, { type: 'endGame', reason: 'time' });
  const dt = Math.max(0, Math.min(5, (now - s.now) / 1000));
  const players = s.players.map((p) => {
    const resting = p.restingUntil !== null;
    // Energy only refills while making camp.
    const energy = resting ? Math.min(MAX_ENERGY, p.energy + dt * REST_REGEN) : p.energy;
    return { ...p, energy, restingUntil: resting && energy < MAX_ENERGY ? p.restingUntil : null };
  });
  const shop = now >= s.shop.nextAt ? rollShop(now) : s.shop;
  let next = direct(stepWorld({ ...s, now, players, shop }));
  if (next.sos.some((x) => x.status === 'open' && now - x.at > SOS_TTL_MS)) {
    next = { ...next, sos: next.sos.map((x) => (x.status === 'open' && now - x.at > SOS_TTL_MS ? { ...x, status: 'expired' } : x)) };
  }
  return next;
}

/**
 * One player's part of a clock tick: their task clock, and Double or Nothing offers.
 * In an online game the host runs this for each player's own view.
 */
export function personalTick(s: GameState, prevNow: number, now: number): GameState {
  if (s.endReason) return s;
  let next = armTasks(expireTasks(s));
  // Double or Nothing turns up at random, never in the middle of a mini-game; unanswered, it passes.
  // Pop-ups wait while you play: a pending offer or SOS keeps its full answer time for when you're done.
  if (next.screen === 'activity') {
    const step = now - prevNow;
    const meId = mePlayer(next)?.id;
    if (next.gamble.offerAt !== null) next = { ...next, gamble: { ...next.gamble, offerAt: next.gamble.offerAt + step } };
    if (next.sos.some((x) => x.status === 'open' && x.to === meId)) {
      next = { ...next, sos: next.sos.map((x) => (x.status === 'open' && x.to === meId ? { ...x, at: x.at + step } : x)) };
    }
  }
  const me = mePlayer(next);
  const g = next.gamble;
  if (g.offerAt === null && now >= g.nextAt && me && me.points > 0 && !me.downedAt && (next.screen === 'zone' || next.screen === 'map')) {
    next = { ...next, gamble: { ...g, offerAt: now, result: null } };
  } else if (g.offerAt !== null && now - g.offerAt > GAMBLE_ANSWER_MS) {
    next = log({ ...next, gamble: { offerAt: null, nextAt: now + between(GAMBLE_GAP_MS), result: null } }, 'Double or Nothing expired — you kept your points.', 'info');
  }
  return next;
}

export const reviveWindowLeft = (s: GameState, p: Player) =>
  p.downedAt ? Math.max(0, REVIVE_WINDOW_MS - (s.now - p.downedAt)) : 0;

export const GameCtx = createContext<{ state: GameState; dispatch: (a: Action) => void } | null>(null);

export const useGame = () => {
  const ctx = useContext(GameCtx);
  if (!ctx) throw new Error('useGame outside provider');
  return ctx;
};
