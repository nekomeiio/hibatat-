import type { MaterialId } from '../game/types';

// Every number in this file is a first guess to be tuned in playtesting (plan §18).

export const MATERIAL_PRICE: Record<MaterialId, number> = {
  seeds: 10,
  filters: 15,
  recyclers: 15,
  neutralisers: 20,
  parts: 15,
  habitat: 12,
};

/** Continent tasks drawn per continent; all must be done before you can leave it. */
export const TASKS_PER_ZONE = 3;
/** A task's time limit: a base, plus this many seconds for every point its materials cost. */
export const TASK_TIME_BASE_S = 60;
export const TASK_TIME_PER_POINT_S = 4;
/** The shop shows this many random materials, restocking every SHOP_ROLL_MS. */
export const SHOP_SLOTS = 3;
export const SHOP_ROLL_MS = 45_000;

/** Double or Nothing: the first offer, then a random gap between offers, and how long you have to answer. */
export const GAMBLE_FIRST_MS = 2.5 * 60_000;
export const GAMBLE_GAP_MS: [number, number] = [3 * 60_000, 6 * 60_000];
export const GAMBLE_ANSWER_MS = 20_000;
/** An SOS waits this long for an answer. A simulated helper does this many things for you. */
export const SOS_TTL_MS = 30_000;
export const SOS_BOT_HELP = 2;

// ---- Roles: individual + group progress ----
/** Each Iba's personal goal for their role's resource. */
export const ROLE_TARGET = 24;
/** Collected for winning a mini-game (half, rounded up, for a small co-op share)… */
export const ROLE_PER_WIN = 3;
/** …and for every material put into a restoration task or incident. */
export const ROLE_PER_UNIT = 1;
/** How much of Earth health the six roles make up; the rest is the regions' games and tasks. */
export const ROLE_SHARE = 0.5;
/** Once every region is saved, simulated Ibas who haven't filled their role play this much more often. */
export const BOT_CATCHUP_CHANCE = 0.8;

export const STARTING_HEARTS = 3;
export const STARTING_POINTS = 20;
export const REVIVE_WINDOW_MS = 15_000;
export const SESSION_TARGET_MS = 20 * 60_000;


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
/** Energy only comes back by making camp: this much per second while resting. It never refills on its own. */
export const REST_REGEN = 12;
export const BASE_CAPACITY = 12;
/** At full load, movement costs this much extra. */
export const LOAD_PENALTY = 0.6;
/** Entering a seasonal hazard doubles the cost. */
export const HAZARD_MULT = 2;

// ---- Market ----
export const STOCK_TARGET = 8;
export const STOCK_START = 6;
/** Scavenged supply per ecology tick for every material, and extra per working facility. */
export const BASE_SUPPLY = 0.15;
/** At empty stock, prices rise by this fraction. */
export const SCARCITY_MARKUP = 0.8;
