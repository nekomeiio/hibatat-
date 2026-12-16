import type { GameState, MaterialId, Player, WorldState, ZoneId } from './types';
import {
  FLOWS, LOCAL_SEASONS, MATERIAL_WEIGHT, ROUTE_BASE, ROUTE_INFO, SEASON_NAMES, TERRAIN, WILDLIFE,
  regionById, regionsOf, type RouteKind,
} from '../data/world';
import { MATERIALS, MATERIAL_IDS, ZONES, ZONE_IDS } from '../data/content';
import {
  BASE_CAPACITY, BASE_SUPPLY, ECO_TICK_MS,
  FIRST_INCIDENT_MS, HAZARD_MULT, INCIDENT_MIN_GAP_MS, LOAD_PENALTY, MATERIAL_PRICE, OWN_PRESSURE_RATE,
  SCARCITY_MARKUP, SEASON_MS, STOCK_START, STOCK_TARGET, WILDLIFE_RELIEF, WILDLIFE_REWARD,
} from '../data/balance';
import { banner, log, neighbours, updatePlayer, zoneProgress } from './helpers';
import { spawnIncident } from './events';

// ---------- setup ----------

export const landingRegion = (zone: ZoneId) => regionsOf(zone)[0].id;

export const initialWorld = (now: number): WorldState => ({
  season: 0,
  ecoAt: now + ECO_TICK_MS,
  pressure: Object.fromEntries(ZONE_IDS.map((z) => [z, 15])) as Record<ZoneId, number>,
  flowNow: FLOWS.map(() => 0),
  stock: Object.fromEntries(MATERIAL_IDS.map((m) => [m, STOCK_START])) as Record<MaterialId, number>,
  wildlife: Object.fromEntries(WILDLIFE.map((w) => [w.id, { zone: w.routine[0][0], region: w.routine[0][1] }])),
  lastIncidentAt: 0,
});

// ---------- seasons ----------

export const localSeason = (s: GameState, zone: ZoneId) => LOCAL_SEASONS[zone][s.world.season];

// ---------- routes ----------

export const routeKey = (a: ZoneId, b: ZoneId) => [a, b].sort().join('|');

export const routeInfo = (a: ZoneId, b: ZoneId): { name: string; kind: RouteKind } =>
  ROUTE_INFO[routeKey(a, b)] ?? { name: `${ZONES[a].name}–${ZONES[b].name} passage`, kind: 'sea' };

export interface Condition { label: string; mult: number }

/** Seasonal conditions on a route, each with its environmental cause. */
export function routeConditions(s: GameState, a: ZoneId, b: ZoneId): Condition[] {
  const kind = routeInfo(a, b).kind;
  const out: Condition[] = [];
  for (const z of [a, b]) {
    const ls = localSeason(s, z);
    if (kind === 'sea' && ls.weather === 'storm') out.push({ label: `${ls.name} (${ZONES[z].name})`, mult: 2 });
    if (kind === 'sea' && z === 'asia' && s.world.season === 1) out.push({ label: 'Monsoon swell', mult: 1.3 });
    if (z === 'antarctica' && s.world.season === 1) out.push({ label: 'Polar-night sea ice', mult: 1.5 });
    if (z === 'antarctica' && s.world.season === 3 && kind === 'ice') out.push({ label: 'Melting floes', mult: 1.5 });
    if (z === 'europe' && s.world.season === 3 && kind === 'mountain') out.push({ label: 'Snow on the pass', mult: 1.5 });
  }
  return out;
}


// ---------- carrying ----------

export const carried = (p: Player) => MATERIAL_IDS.reduce((sum, m) => sum + p.inventory[m] * MATERIAL_WEIGHT[m], 0);
export const capacity = (_p: Player) => BASE_CAPACITY;
const loadMult = (p: Player) => 1 + LOAD_PENALTY * Math.min(1, carried(p) / capacity(p));

// ---------- movement ----------

/** Energy for one route leg between two connected zones. */
function legCost(s: GameState, p: Player, a: ZoneId, b: ZoneId) {
  const kind = routeInfo(a, b).kind;
  let cost = ROUTE_BASE[kind];
  for (const c of routeConditions(s, a, b)) cost *= c.mult;
  return cost * loadMult(p);
}

/**
 * Every zone is reachable: the cheapest chain of routes from where the player stands.
 * Far zones cost the sum of their legs, so distance and seasons still matter.
 */
export function travelPlan(s: GameState, p: Player, to: ZoneId): { cost: number; via: ZoneId[] } {
  const dist = new Map<ZoneId, number>([[p.zone, 0]]);
  const prev = new Map<ZoneId, ZoneId>();
  const open = new Set<ZoneId>([p.zone]);
  const done = new Set<ZoneId>();
  while (open.size) {
    const at = [...open].sort((x, y) => dist.get(x)! - dist.get(y)!)[0];
    open.delete(at);
    done.add(at);
    if (at === to) break;
    for (const n of neighbours(s.routes, at)) {
      if (done.has(n)) continue;
      const d = dist.get(at)! + legCost(s, p, at, n);
      if (d < (dist.get(n) ?? Infinity)) { dist.set(n, d); prev.set(n, at); open.add(n); }
    }
  }
  const via: ZoneId[] = [];
  for (let z = prev.get(to); z && z !== p.zone; z = prev.get(z)) via.unshift(z);
  return { cost: Math.round(dist.get(to) ?? Infinity), via };
}

export const travelCost = (s: GameState, p: Player, to: ZoneId) => travelPlan(s, p, to).cost;

/** "Atlantic crossing" for a direct route, or "via Europe" for a longer trip. */
export const travelLabel = (s: GameState, p: Player, to: ZoneId) => {
  const { via } = travelPlan(s, p, to);
  return via.length ? `via ${via.map((z) => ZONES[z].name).join(', ')}` : routeInfo(p.zone, to).name;
};

/** Whether a region is a seasonal hazard right now (and why). */
export function regionHazard(s: GameState, regionId: string) {
  const r = regionById(regionId);
  const ls = localSeason(s, r.zone);
  return ls.hazardRegion === regionId ? { why: ls.note } : null;
}

export function regionCost(s: GameState, p: Player, regionId: string) {
  const r = regionById(regionId);
  let cost = TERRAIN[r.terrain].cost * (localSeason(s, r.zone).terrain?.[r.terrain] ?? 1);
  if (regionHazard(s, regionId)) cost *= HAZARD_MULT;
  return Math.round(cost * loadMult(p));
}

// ---------- economy ----------


export function price(s: GameState, m: MaterialId) {
  const scarcity = Math.max(0, 1 - s.world.stock[m] / STOCK_TARGET);
  return Math.round(MATERIAL_PRICE[m] * (1 + SCARCITY_MARKUP * scarcity));
}


// ---------- the ecology tick ----------

function stepSeason(s: GameState): GameState {
  const season = Math.floor((s.now - (s.startedAt ?? s.now)) / SEASON_MS) % 4;
  if (season === s.world.season) return s;
  let next: GameState = { ...s, world: { ...s.world, season } };
  const lines = ZONE_IDS.map((z) => `${LOCAL_SEASONS[z][season].icon} ${ZONES[z].name}: ${LOCAL_SEASONS[z][season].name}`).join(' · ');
  next = banner(next, { kind: 'season', title: `${SEASON_NAMES[season]} arrives`, body: lines });
  next = log(next, `The season turns: ${SEASON_NAMES[season]}. Routes, terrain and supply have shifted.`);
  return stepWildlife(next);
}

function stepWildlife(s: GameState): GameState {
  let next = s;
  const me = s.players.find((p) => p.id === s.me);
  const wildlife = { ...s.world.wildlife };
  for (const w of WILDLIFE) {
    const cur = wildlife[w.id];
    let [zone, region] = w.routine[s.world.season];
    // The herd only waits at the village well if it actually gives water.
    if (region === 'af-village' && !s.zones.africa.reachedFull) region = 'af-oasis';
    if (zone !== cur.zone && zoneProgress(s.zones[zone]) < w.needs) {
      if (me && (me.zone === zone || me.zone === cur.zone)) next = log(next, `${w.icon} The ${w.name.toLowerCase()} didn't come to ${ZONES[zone].name} — it's still too damaged for them.`, 'warn');
      continue;
    }
    wildlife[w.id] = { zone, region };
    if (zone !== cur.zone) {
      // Returning wildlife reward whoever is there and ease the zone a little.
      for (const p of next.players.filter((x) => x.zone === zone)) next = updatePlayer(next, p.id, (x) => ({ ...x, points: x.points + WILDLIFE_REWARD }));
      next = { ...next, world: { ...next.world, pressure: { ...next.world.pressure, [zone]: Math.max(0, next.world.pressure[zone] - WILDLIFE_RELIEF) } } };
      if (me?.zone === zone) next = banner(next, { kind: 'wildlife', title: `${w.icon} The ${w.name.toLowerCase()} has returned`, body: `${w.why} Everyone here gains +${WILDLIFE_REWARD} points.` });
      next = log(next, `${w.icon} ${w.name} migrated to ${ZONES[zone].name}.`, 'good');
    }
  }
  return { ...next, world: { ...next.world, wildlife } };
}

function stepPressure(s: GameState): { s: GameState; inflow: Record<ZoneId, { amount: number; cause: string }> } {
  const pressure = { ...s.world.pressure };
  const inflow = {} as Record<ZoneId, { amount: number; cause: string }>;
  for (const z of ZONE_IDS) pressure[z] += OWN_PRESSURE_RATE * (1 - zoneProgress(s.zones[z])) * localSeason(s, z).pressure;
  const flowNow = FLOWS.map((f) => {
    const amount = f.rate * (1 - zoneProgress(s.zones[f.from])) * localSeason(s, f.from).outflow;
    pressure[f.to] += amount;
    if (!inflow[f.to] || inflow[f.to].amount < amount) inflow[f.to] = { amount, cause: f.cause };
    return amount;
  });
  for (const z of ZONE_IDS) pressure[z] = Math.min(100, pressure[z]);
  return { s: { ...s, world: { ...s.world, pressure, flowNow } }, inflow };
}

function stepMarket(s: GameState): GameState {
  const stock = { ...s.world.stock };
  for (const m of MATERIAL_IDS) stock[m] += BASE_SUPPLY;
  for (const m of MATERIAL_IDS) stock[m] = Math.min(STOCK_TARGET * 1.5, stock[m]);
  return { ...s, world: { ...s.world, stock } };
}

function stepIncidents(s: GameState, inflow: Record<ZoneId, { amount: number; cause: string }>): GameState {
  if (!s.startedAt || s.now - s.startedAt < FIRST_INCIDENT_MS || s.now - s.world.lastIncidentAt < INCIDENT_MIN_GAP_MS) return s;
  const critical = ZONE_IDS.filter((z) => s.world.pressure[z] >= 100 && !s.incidents.active[z]).sort((a, b) => s.world.pressure[b] - s.world.pressure[a]);
  if (!critical.length) return s;
  const z = critical[0];
  const own = OWN_PRESSURE_RATE * (1 - zoneProgress(s.zones[z])) * localSeason(s, z).pressure;
  const ls = localSeason(s, z);
  const ownCause = `Unrestored damage from ${ZONES[z].crisis.toLowerCase()} kept building until something gave way.`;
  // Blame the season only when it actually made things worse.
  const cause = inflow[z] && inflow[z].amount > own ? inflow[z].cause : ls.pressure > 1 ? `${ownCause} ${ls.note}` : ownCause;
  const next = spawnIncident(s, z, cause);
  return { ...next, world: { ...next.world, lastIncidentAt: s.now } };
}

/** The planet's heartbeat: seasons, pressure and flows, supply, wildlife and incidents. */
export function stepWorld(s: GameState): GameState {
  if (!s.startedAt || s.now < s.world.ecoAt) return s;
  let next = stepSeason({ ...s, world: { ...s.world, ecoAt: s.now + ECO_TICK_MS } });
  const p = stepPressure(next);
  next = stepMarket(p.s);
  return stepIncidents(next, p.inflow);
}

export const materialName = (m: MaterialId) => MATERIALS[m].name;
