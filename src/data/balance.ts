import type { Inventory, MaterialId } from '../game/types';

// Every number in this file is a first guess to be tuned in playtesting (plan §18).

export const MATERIAL_PRICE: Record<MaterialId, number> = {
  seeds: 10,
  filters: 15,
  recyclers: 15,
  neutralisers: 20,
  parts: 15,
  habitat: 12,
};

/** Multiplier on every base restoration task's material requirement. */
export const TASK_SCALE = 2;

export const STARTING_HEARTS = 3;
export const STARTING_POINTS = 20;
export const REVIVE_WINDOW_MS = 15_000;
export const SESSION_TARGET_MS = 35 * 60_000;

/** Final shared milestone: unlocked once all six zones have reached 100% at least once. */
export const HOME_REQUIREMENT: Inventory = {
  seeds: 2,
  filters: 2,
  recyclers: 2,
  neutralisers: 2,
  parts: 2,
  habitat: 2,
};

/** How often a simulated Iba takes a turn (move, earn, buy or contribute). */
export const BOT_TICK_MS = 6_000;
/** Chance per turn that a bot finishes an activity — tuned so bots earn roughly as fast as a person (~1 activity / 75 s). */
export const BOT_PLAY_CHANCE = 0.08;
export const ALL_DOWNED_MS = 5 * 60_000;

// ---- Phase 3: cooperation ----
/** Largest co-op group, including the host. */
export const COOP_MAX = 3;
export const REQUEST_TTL_MS = 30_000;
/** A co-op participant earns the full reward at this share of the work, half below it. */
export const COOP_FULL_SHARE = 0.2;

// ---- Phase 4: incidents and major events ----
/** Incidents are caused by environmental pressure (see world.ts), but never earlier than this… */
export const FIRST_INCIDENT_MS = 4 * 60_000;
/** …and never closer together than this. A zone at 100 pressure waits its turn as "critical". */
export const INCIDENT_MIN_GAP_MS = 3 * 60_000;
/** An unresolved incident shows as "spreading" after this long. Visual only — no penalty. */
export const INCIDENT_SPREAD_MS = 3 * 60_000;
export const FIRST_EVENT_MS = 7 * 60_000;
export const EVENT_GAP_MS: [number, number] = [5 * 60_000, 7 * 60_000];
export const RESOURCE_SHIFT_MS = 3 * 60_000;
export const SHIFTING_EARTH_MS = 4 * 60_000;
/** How long the Great Exchange counts as "active" so no other major event overlaps its announcement. */
export const GREAT_EXCHANGE_MS = 30_000;
/** Share of players transported, rounded down, at least 2 and never everyone. */
export const EXCHANGE_SHARE = 0.5;

// ---- World simulation ----
export const SEASON_MS = 3.5 * 60_000;
export const ECO_TICK_MS = 5_000;
/** Pressure a fully damaged zone builds on its own per ecology tick. Restoration lowers it proportionally. */
export const OWN_PRESSURE_RATE = 0.9;
/** Resolving an incident relieves this much pressure; a wildlife return relieves a little. */
export const INCIDENT_RELIEF = 45;
export const WILDLIFE_RELIEF = 10;
export const WILDLIFE_REWARD = 8;

// ---- Movement ----
export const MAX_ENERGY = 100;
/** Passive regeneration per second, and while resting. */
export const ENERGY_REGEN = 0.4;
export const REST_REGEN = 12;
export const BASE_CAPACITY = 12;
export const HARNESS_CAPACITY = 8;
/** At full load, movement costs this much extra (halved with a harness). */
export const LOAD_PENALTY = 0.6;
/** Entering a seasonal hazard without the right gear doubles the cost. */
export const HAZARD_MULT = 2;

// ---- Market ----
export const STOCK_TARGET = 8;
export const STOCK_START = 6;
/** Scavenged supply per ecology tick for every material, and extra per working facility. */
export const BASE_SUPPLY = 0.15;
export const FACILITY_SUPPLY = 0.4;
/** At empty stock, prices rise by this fraction. */
export const SCARCITY_MARKUP = 0.8;
export const FACTION_PERK_AT = 40;
export const FACTION_DISCOUNT = 0.25;
export const CARAVAN_STAY_MS = 30_000;
export const CARAVAN_SAIL_MS = 20_000;
