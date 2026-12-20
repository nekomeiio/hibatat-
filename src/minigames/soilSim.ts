/**
 * Save the Soil: the farmland simulation (no DOM), so every rule can be tested without a browser.
 *
 * Each of the 16 tiles has moisture (0..1), soil health (0..1: structure and topsoil) and its protections.
 * Moisture drains with the weather; dry, exposed soil erodes (fast in wind, and down slopes in rain);
 * moist soil heals, but badly eroded soil only heals once it has a conservation treatment.
 */
export const N = 4;
export const TILES = N * N;
export const TIME = 120;
/** Restore and protect at least this share of the farmland. */
export const GOAL = 0.7;
export const GOAL_TILES = Math.ceil(TILES * GOAL);
/** This many desertified tiles and the farm is lost. */
export const DESERT_LIMIT = 5;

export type ToolId = 'mulch' | 'drip' | 'tank' | 'plant' | 'terrace';
export const TOOL_IDS: ToolId[] = ['mulch', 'drip', 'tank', 'plant', 'terrace'];
export const TOOLS: Record<ToolId, { name: string; supply: number; blurb: string }> = {
  mulch: { name: 'Mulching', supply: 6, blurb: 'Cover the soil with dry leaves and straw. Slows moisture loss and shields it from wind.' },
  drip: { name: 'Drip Irrigation', supply: 6, blurb: 'Waters the roots slowly, so little is wasted. Restores moisture; uses 15 stored water.' },
  tank: { name: 'Rainwater Harvesting', supply: 2, blurb: 'A tank that catches rain. Each one stores more water, and fills fast whenever it rains.' },
  plant: { name: 'Planting Vegetation', supply: 7, blurb: 'Grass and small plants. Their roots hold the soil together against wind, and shade it.' },
  terrace: { name: 'Terrace Farming', supply: 3, blurb: 'Steps cut into a slope stop rain running off and carrying the soil away. Sloped tiles only.' },
};
export const DRIP_COST = 15;
export const DRIP_GAIN = 0.45;

export const STAGE_NAMES = ['', 'Healthy soil', 'Slightly dry soil', 'Dry soil', 'Dehydrated soil', 'Eroding soil', 'Desertified land'];

export type Weather = 'dry' | 'wind' | 'rain';
export interface WeatherEvent { kind: 'wind' | 'rain'; start: number; end: number }
export const WARN = 4;   // seconds of warning before wind or rain

/** Rates, per second. Tuned so a careful player restores the farm in about 1½–2 minutes. */
export const RATE = {
  dry: 0.012,            // moisture lost in dry weather
  windDry: 0.02,         // ...and in wind
  rain: 0.08,            // moisture gained in rain
  mulchKeeps: 0.35,      // mulched soil loses only this share
  shadeKeeps: 0.8,       // grown plants shade the soil
  erodeDry: 0.006,       // exposed, dehydrated soil crumbling
  erodeWind: 0.035,      // exposed, dry soil blown away
  runoff: 0.03,          // a bare slope washing away in rain
  heal: 0.03,            // moist, treated soil recovering
  healPlants: 0.045,
  healBare: 0.008,       // moist untreated soil (only if not badly eroded)
  grow: 0.12, wilt: 0.02,
  rainWater: 1, tankWater: 5,
};

export interface Tile {
  m: number; h: number;
  sloped: boolean;
  mulch: boolean; terrace: boolean; tank: boolean;
  /** -1: no plants; else growth 0..1 (they protect from 0.5). */
  plant: number;
  everDesert: boolean;
}

/** The soil stage 1..6 a tile shows: low health (erosion) outranks moisture. */
export function stageOf(t: Tile): number {
  if (t.h < 0.15) return 6;
  if (t.h < 0.4) return 5;
  const ms = t.m >= 0.6 ? 1 : t.m >= 0.42 ? 2 : t.m >= 0.26 ? 3 : 4;
  return Math.max(ms, t.h < 0.55 ? 3 : t.h < 0.7 ? 2 : 1);
}
export const plantsHold = (t: Tile) => t.plant >= 0.5;
/** Covered against the weather: mulch or grown plants, and a terrace too if it's on a slope. */
export const isProtected = (t: Tile) => (t.mulch || plantsHold(t)) && (!t.sloped || t.terrace);
export const isRestored = (t: Tile) => stageOf(t) <= 2 && isProtected(t);
/** Bare to the wind: nothing covering or holding the soil. */
export const isExposed = (t: Tile) => !t.mulch && !plantsHold(t);

export type Fx = { kind: 'apply'; tool: ToolId; tile: number } | { kind: 'reject'; tile: number; reason: string };

export interface SoilEvents { change?: () => void; win?: () => void; lose?: (why: 'desert' | 'time') => void }

export class SoilSim {
  tiles: Tile[] = [];
  supply: Record<ToolId, number> = { mulch: 0, drip: 0, tank: 0, plant: 0, terrace: 0 };
  water = 0;
  t = 0;
  events: WeatherEvent[] = [];
  over: 'won' | 'lost' | null = null;
  lostWhy: 'desert' | 'time' | null = null;
  /** Visual events for the renderer (it empties this). */
  fx: Fx[] = [];
  everDesert = 0;
  private rnd: () => number;
  ev: SoilEvents;
  private lastSig = '';

  constructor(ev: SoilEvents = {}, rnd: () => number = Math.random) { this.ev = ev; this.rnd = rnd; this.reset(); }

  get tanks() { return this.tiles.filter((t) => t.tank).length; }
  get waterCap() { return 60 + 40 * this.tanks; }

  /** A fresh farm: a mix of healthy and damaged soil, three slopes, full tool supplies. */
  reset() {
    const r = this.rnd;
    const kinds: [number, number][] = [
      [0.88, 0.7], [0.86, 0.66], [0.84, 0.72], [0.8, 0.64],           // healthy
      [0.74, 0.5], [0.72, 0.48], [0.7, 0.52], [0.72, 0.45],           // slightly dry
      [0.62, 0.34], [0.6, 0.3], [0.58, 0.32], [0.56, 0.28],           // dry
      [0.5, 0.2], [0.47, 0.18], [0.46, 0.16],                         // dehydrated
      [0.3, 0.14],                                                    // eroding
    ];
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    const slopes = new Set<number>();
    while (slopes.size < 3) slopes.add(Math.floor(r() * TILES));
    this.tiles = kinds.map(([h, m], i) => ({ h, m, sloped: slopes.has(i), mulch: false, terrace: false, tank: false, plant: -1, everDesert: false }));
    for (const id of TOOL_IDS) this.supply[id] = TOOLS[id].supply;
    this.water = 30;
    this.t = 0; this.over = null; this.lostWhy = null; this.fx = []; this.everDesert = 0; this.lastSig = '';
    // Weather: dry spells broken by wind and rain, each announced WARN seconds ahead.
    this.events = [];
    let at = 9 + r() * 3, next: 'wind' | 'rain' = r() < 0.5 ? 'wind' : 'rain';
    while (at < TIME) {
      const len = next === 'wind' ? 6 + r() * 2 : 6 + r() * 3;
      this.events.push({ kind: next, start: at, end: at + len });
      at += len + 9 + r() * 5;
      next = next === 'wind' ? (r() < 0.75 ? 'rain' : 'wind') : (r() < 0.75 ? 'wind' : 'rain');
    }
    this.ev.change?.();
  }

  weather(at = this.t): Weather {
    for (const e of this.events) if (at >= e.start && at < e.end) return e.kind;
    return 'dry';
  }
  /** The next wind or rain within the warning window, with seconds to go. */
  warning(): { kind: 'wind' | 'rain'; in: number } | null {
    for (const e of this.events) if (e.start > this.t && e.start - this.t <= WARN) return { kind: e.kind, in: e.start - this.t };
    return null;
  }

  /** Why a tool can't go on a tile (null if it can). */
  check(tool: ToolId, i: number): string | null {
    const t = this.tiles[i];
    if (this.over) return 'The game is over';
    if (!t) return 'No tile there';
    if (this.supply[tool] <= 0) return `No ${TOOLS[tool].name.toLowerCase()} left`;
    switch (tool) {
      case 'mulch': return t.mulch ? 'Already mulched' : null;
      case 'drip': return this.water < DRIP_COST ? 'Not enough stored water: harvest some rain' : t.m >= 0.95 ? 'Already soaked' : null;
      case 'tank': return t.tank ? 'There is a tank here already' : null;
      case 'plant': return t.plant >= 0 ? 'Already planted' : null;
      case 'terrace': return !t.sloped ? 'Terraces only work on sloped land' : t.terrace ? 'Already terraced' : null;
    }
  }

  /** Use a tool on a tile. Returns false (and a shake) if it can't be used there. */
  apply(tool: ToolId, i: number): boolean {
    const why = this.check(tool, i);
    if (why) { if (this.tiles[i]) this.fx.push({ kind: 'reject', tile: i, reason: why }); return false; }
    const t = this.tiles[i];
    this.supply[tool]--;
    if (tool === 'mulch') t.mulch = true;
    else if (tool === 'drip') { this.water -= DRIP_COST; t.m = Math.min(1, t.m + DRIP_GAIN); }
    else if (tool === 'tank') t.tank = true;
    else if (tool === 'plant') t.plant = 0;
    else t.terrace = true;
    this.fx.push({ kind: 'apply', tool, tile: i });
    this.ev.change?.();
    this.judge();
    return true;
  }

  update(dt: number) {
    if (this.over) return;
    this.t += dt;
    const w = this.weather();
    for (const t of this.tiles) {
      // Moisture.
      if (w === 'rain') t.m += RATE.rain * dt * (t.sloped && !t.terrace ? 0.4 : 1);   // a bare slope sheds the rain
      else t.m -= (w === 'wind' ? RATE.windDry : RATE.dry) * (t.mulch ? RATE.mulchKeeps : 1) * (plantsHold(t) ? RATE.shadeKeeps : 1) * dt;
      t.m = Math.max(0, Math.min(1, t.m));
      // Plants grow in moist soil and wilt in dry.
      if (t.plant >= 0) t.plant = Math.max(0, Math.min(1, t.plant + (t.m >= 0.3 ? RATE.grow : -RATE.wilt) * dt));
      // Erosion.
      const cover = (t.mulch ? 0.35 : 1) * (plantsHold(t) ? 0.15 : 1);
      let loss = 0;
      if (t.m < 0.26) loss += RATE.erodeDry * cover;
      if (w === 'wind' && t.m < 0.42) loss += RATE.erodeWind * cover;
      if (w === 'rain' && t.sloped && !t.terrace) loss += RATE.runoff * (plantsHold(t) ? 0.35 : 1);
      // Recovery: moist soil heals; badly eroded soil only with a treatment.
      let gain = 0;
      if (t.m >= 0.42) {
        if (plantsHold(t)) gain = RATE.healPlants;
        else if (t.mulch || t.terrace || t.plant >= 0) gain = RATE.heal;
        else if (t.h >= 0.4) gain = RATE.healBare;
      }
      t.h = Math.max(0, Math.min(1, t.h + (gain - loss) * dt));
      if (t.h < 0.15 && !t.everDesert) { t.everDesert = true; this.everDesert++; }
    }
    if (w === 'rain') this.water = Math.min(this.waterCap, this.water + (RATE.rainWater + RATE.tankWater * this.tanks) * dt);
    this.judge();
    // Tell the HUD only when something it shows has changed.
    const sig = `${this.restored()}|${this.deserts()}|${Math.floor(this.water)}|${w}|${this.warning()?.kind ?? ''}|${Math.ceil(this.warning()?.in ?? 0)}|${this.tiles.map((t) => `${stageOf(t)}${Math.round(t.m * 20)}${Math.round(t.h * 20)}${t.plant >= 0.5 ? 1 : 0}`).join('')}`;
    if (sig !== this.lastSig) { this.lastSig = sig; this.ev.change?.(); }
  }

  restored() { return this.tiles.filter(isRestored).length; }
  deserts() { return this.tiles.filter((t) => stageOf(t) === 6).length; }

  private judge() {
    if (this.over) return;
    if (this.restored() >= GOAL_TILES) { this.over = 'won'; this.ev.change?.(); this.ev.win?.(); return; }
    if (this.deserts() >= DESERT_LIMIT) { this.over = 'lost'; this.lostWhy = 'desert'; this.ev.change?.(); this.ev.lose?.('desert'); }
  }

  /** The timer ran out: a loss, once. */
  timeUp() { if (!this.over) { this.over = 'lost'; this.lostWhy = 'time'; this.ev.change?.(); this.ev.lose?.('time'); } }
}
