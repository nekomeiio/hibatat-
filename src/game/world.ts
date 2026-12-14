import type { GameState, MaterialId, Player, WorldState, ZoneId } from './types';
import {
  FACILITIES, FACTIONS, FLOWS, GEAR, LOCAL_SEASONS, MATERIAL_WEIGHT, ROUTE_BASE, ROUTE_INFO, SEASON_NAMES, TERRAIN, WILDLIFE,
  regionById, regionsOf, type FactionId, type GearId, type RouteKind, type Terrain,
} from '../data/world';
import { MATERIALS, MATERIAL_IDS, ZONES, ZONE_IDS } from '../data/content';
import {
  BASE_CAPACITY, BASE_SUPPLY, CARAVAN_SAIL_MS, CARAVAN_STAY_MS, ECO_TICK_MS, FACILITY_SUPPLY, FACTION_DISCOUNT, FACTION_PERK_AT,
  FIRST_INCIDENT_MS, HARNESS_CAPACITY, HAZARD_MULT, INCIDENT_MIN_GAP_MS, LOAD_PENALTY, MATERIAL_PRICE, OWN_PRESSURE_RATE,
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
  standing: Object.fromEntries(FACTIONS.map((f) => [f.id, 20])) as Record<FactionId, number>,
  caravan: { zone: 'europe', to: null, departAt: now + CARAVAN_STAY_MS, arriveAt: 0, stalled: null, goods: { parts: 2, seeds: 3 } },
  wildlife: Object.fromEntries(WILDLIFE.map((w) => [w.id, { zone: w.routine[0][0], region: w.routine[0][1] }])),
  lastIncidentAt: 0,
});

// ---------- seasons ----------

export const localSeason = (s: GameState, zone: ZoneId) => LOCAL_SEASONS[zone][s.world.season];

// ---------- routes ----------

export const routeKey = (a: ZoneId, b: ZoneId) => [a, b].sort().join('|');

export const routeInfo = (a: ZoneId, b: ZoneId): { name: string; kind: RouteKind } =>
  ROUTE_INFO[routeKey(a, b)] ?? { name: `${ZONES[a].name}–${ZONES[b].name} passage`, kind: 'sea' };

export interface Condition { label: string; mult: number; easedBy: GearId }

/** Seasonal conditions on a route, each with its environmental cause and the gear that eases it. */
export function routeConditions(s: GameState, a: ZoneId, b: ZoneId): Condition[] {
  const kind = routeInfo(a, b).kind;
  const out: Condition[] = [];
  for (const z of [a, b]) {
    const ls = localSeason(s, z);
    if (kind === 'sea' && ls.weather === 'storm') out.push({ label: `${ls.name} (${ZONES[z].name})`, mult: 2, easedBy: 'floatRaft' });
    if (kind === 'sea' && z === 'asia' && s.world.season === 1) out.push({ label: 'Monsoon swell', mult: 1.3, easedBy: 'floatRaft' });
    if (z === 'antarctica' && s.world.season === 1) out.push({ label: 'Polar-night sea ice', mult: 1.5, easedBy: 'iceGrips' });
    if (z === 'antarctica' && s.world.season === 3 && kind === 'ice') out.push({ label: 'Melting floes', mult: 1.5, easedBy: 'iceGrips' });
    if (z === 'europe' && s.world.season === 3 && kind === 'mountain') out.push({ label: 'Snow on the pass', mult: 1.5, easedBy: 'climbingKit' });
  }
  return out;
}

/** Storms ground the Driftwood rafts, which is what stops facility goods shipping out. */
export const routeStormy = (s: GameState, a: ZoneId, b: ZoneId) => routeConditions(s, a, b).some((c) => c.mult >= 2);

// ---------- carrying ----------

export const carried = (p: Player) => MATERIAL_IDS.reduce((sum, m) => sum + p.inventory[m] * MATERIAL_WEIGHT[m], 0);
export const capacity = (p: Player) => BASE_CAPACITY + (p.gear.includes('haulHarness') ? HARNESS_CAPACITY : 0);
const loadMult = (p: Player) =>
  1 + (LOAD_PENALTY * (p.gear.includes('haulHarness') ? 0.5 : 1) * Math.min(1, carried(p) / capacity(p)));

// ---------- movement ----------

export function travelCost(s: GameState, p: Player, to: ZoneId) {
  const kind = routeInfo(p.zone, to).kind;
  let cost = ROUTE_BASE[kind];
  for (const g of p.gear) cost *= GEAR[g].routes?.[kind] ?? 1;
  for (const c of routeConditions(s, p.zone, to)) cost *= p.gear.includes(c.easedBy) ? Math.sqrt(c.mult) : c.mult;
  return Math.round(cost * loadMult(p));
}

const HAZARD_GEAR: Record<Terrain, GearId | null> = {
  ice: 'iceGrips', mud: 'wadingBoots', water: 'wadingBoots', sand: 'sunHood', rock: 'climbingKit', urban: null, grass: null, forest: null,
};

/** Whether a region is a seasonal hazard right now, and which gear makes it safe. */
export function regionHazard(s: GameState, regionId: string) {
  const r = regionById(regionId);
  const ls = localSeason(s, r.zone);
  return ls.hazardRegion === regionId ? { why: ls.note, gear: HAZARD_GEAR[r.terrain] } : null;
}

export function regionCost(s: GameState, p: Player, regionId: string) {
  const r = regionById(regionId);
  let cost = TERRAIN[r.terrain].cost * (localSeason(s, r.zone).terrain?.[r.terrain] ?? 1);
  for (const g of p.gear) cost *= GEAR[g].terrain?.[r.terrain] ?? 1;
  const hz = regionHazard(s, regionId);
  if (hz && !(hz.gear && p.gear.includes(hz.gear))) cost *= HAZARD_MULT;
  return Math.round(cost * loadMult(p));
}

// ---------- economy ----------

export const facilityOnline = (s: GameState, taskId: string) => {
  const f = FACILITIES[taskId];
  const t = s.zones[f.zone].tasks.find((x) => x.id === taskId);
  return !!t && t.contributed >= t.required;
};

/** A facility ships when its zone has at least one route the rafts can sail. */
export const zoneShipping = (s: GameState, zone: ZoneId) => neighbours(s.routes, zone).some((n) => !routeStormy(s, zone, n));

export function price(s: GameState, m: MaterialId) {
  const scarcity = Math.max(0, 1 - s.world.stock[m] / STOCK_TARGET);
  const perk = FACTIONS.some((f) => f.discount.includes(m) && s.world.standing[f.id] >= FACTION_PERK_AT);
  return Math.round(MATERIAL_PRICE[m] * (1 + SCARCITY_MARKUP * scarcity) * (perk ? 1 - FACTION_DISCOUNT : 1));
}

export const caravanPrice = (s: GameState, m: MaterialId) =>
  Math.round(MATERIAL_PRICE[m] * (s.world.standing.driftwood >= FACTION_PERK_AT ? 1 : 1.2));

/** Standing changes when the team contributes materials a faction cares about. Machines and forests pull against each other. */
export function shiftStanding(s: GameState, m: MaterialId): GameState {
  const st = { ...s.world.standing };
  for (const f of FACTIONS) if (f.likes.includes(m)) st[f.id] = Math.min(100, st[f.id] + 4);
  if (m === 'parts' || m === 'recyclers') st.seedkeepers = Math.max(0, st.seedkeepers - 1);
  if (m === 'seeds') st.tinkerbots = Math.max(0, st.tinkerbots - 1);
  return { ...s, world: { ...s.world, standing: st } };
}

// ---------- the ecology tick ----------

const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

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
  const me = s.players.find((p) => !p.isBot);
  const wildlife = { ...s.world.wildlife };
  for (const w of WILDLIFE) {
    const cur = wildlife[w.id];
    let [zone, region] = w.routine[s.world.season];
    // The herd only waits at the village well if it actually gives water.
    if (region === 'af-village' && !facilityOnline(s, 'af-pump')) region = 'af-oasis';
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
  for (const [taskId, f] of Object.entries(FACILITIES)) {
    if (facilityOnline(s, taskId) && zoneShipping(s, f.zone)) stock[f.material] += FACILITY_SUPPLY * localSeason(s, f.zone).growth;
  }
  for (const m of MATERIAL_IDS) stock[m] = Math.min(STOCK_TARGET * 1.5, stock[m]);
  return { ...s, world: { ...s.world, stock } };
}

function stepCaravan(s: GameState): GameState {
  const c = s.world.caravan;
  const me = s.players.find((p) => !p.isBot);
  let next = s;
  if (c.to) {
    if (s.now < c.arriveAt) return s;
    const goods: Partial<Record<MaterialId, number>> = {};
    for (const m of [pick(MATERIAL_IDS), pick(MATERIAL_IDS)]) goods[m] = (goods[m] ?? 0) + 2;
    next = { ...s, world: { ...s.world, caravan: { zone: c.to, to: null, departAt: s.now + CARAVAN_STAY_MS, arriveAt: 0, stalled: null, goods } } };
    if (me?.zone === c.to) next = log(next, `🦦 The Driftwood Traders' raft has docked in ${ZONES[c.to].name}.`, 'good');
    return next;
  }
  if (s.now < c.departAt) return s;
  const open = neighbours(s.routes, c.zone).filter((z) => !routeStormy(s, c.zone, z));
  if (!open.length) {
    return { ...s, world: { ...s.world, caravan: { ...c, stalled: 'Storm-bound in port', departAt: s.now + 10_000 } } };
  }
  const to = pick(open);
  return { ...s, world: { ...s.world, caravan: { ...c, to, arriveAt: s.now + CARAVAN_SAIL_MS, stalled: null } } };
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

/** The planet's heartbeat: seasons, pressure and flows, supply, the caravan, wildlife and incidents. */
export function stepWorld(s: GameState): GameState {
  if (!s.startedAt || s.now < s.world.ecoAt) return s;
  let next = stepSeason({ ...s, world: { ...s.world, ecoAt: s.now + ECO_TICK_MS } });
  const p = stepPressure(next);
  next = stepMarket(p.s);
  next = stepCaravan(next);
  return stepIncidents(next, p.inflow);
}

export const materialName = (m: MaterialId) => MATERIALS[m].name;
