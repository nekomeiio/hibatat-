import type { FactionId, GearId } from '../data/world';

export type ZoneId = 'americas' | 'asia' | 'africa' | 'oceania' | 'antarctica' | 'europe';

export type MaterialId = 'seeds' | 'filters' | 'recyclers' | 'neutralisers' | 'parts' | 'habitat';

export type IbaId = 'hiba' | 'siba' | 'shuba' | 'giba' | 'miba' | 'viba';

export type Mood = 'idle' | 'walk' | 'happy' | 'surprised' | 'worried' | 'celebrate' | 'downed';

export type Inventory = Record<MaterialId, number>;

export interface Player {
  id: string;
  iba: IbaId;
  /** Simulated players are local bots, never real online users. */
  isBot: boolean;
  zone: ZoneId;
  hearts: number;
  points: number;
  inventory: Inventory;
  downedAt: number | null;
  region: string;
  energy: number;
  gear: GearId[];
  restingUntil: number | null;
}

/** One piece of restoration work. Origin 'incident' tasks are added later and never replace base ones. */
export interface RestorationTask {
  id: string;
  label: string;
  material: MaterialId;
  required: number;
  contributed: number;
  origin: 'base' | 'incident';
}

export interface ZoneState {
  id: ZoneId;
  tasks: RestorationTask[];
  /** True once every known task was completed at some point; never reset. */
  reachedFull: boolean;
}

export type Timing = 'timed' | 'goal' | 'relaxed';

export interface ActivityDef {
  id: string;
  zone: ZoneId;
  /** Activities happen somewhere: you must be in this region to play. */
  region: string;
  name: string;
  blurb: string;
  timing: Timing;
  /** Whether the activity can be played cooperatively (Phase 3). */
  coop: boolean;
  /** Whether failing costs a heart. Relaxed activities never do. */
  heartOnFail: boolean;
  reward: number;
  /** Implemented activities have a component; others show as "coming soon". */
  implemented: boolean;
}

export interface LogEntry {
  id: number;
  at: number;
  text: string;
  tone: 'info' | 'good' | 'warn';
}

export interface ChatMessage {
  id: number;
  at: number;
  /** Player id, or null for system notices such as resource exchanges. */
  from: string | null;
  kind: 'text' | 'preset' | 'emoji' | 'help' | 'system';
  text: string;
  zone?: ZoneId;
}

export interface ActivityRequest {
  id: number;
  from: string;
  activity: string;
  zone: ZoneId;
  createdAt: number;
  /** Players who answered. Accepted players join the co-op session. */
  responses: Record<string, 'accepted' | 'declined'>;
  status: 'open' | 'started' | 'closed';
}

export interface TradeOffer {
  id: number;
  from: string;
  to: string;
  give: { material: MaterialId; qty: number };
  /** null makes the offer a gift. */
  want: { material: MaterialId; qty: number } | null;
  createdAt: number;
  status: 'open' | 'accepted' | 'declined' | 'failed';
}

export interface CoopSession {
  activity: string;
  partners: string[];
}

export interface Incident {
  taskId: string;
  label: string;
  since: number;
  /** The environmental cause, so no incident is ever random. */
  cause: string;
}

/** The three major rule changes. Only one may be active at a time. */
export type MajorEvent =
  | { kind: 'resourceShift'; material: MaterialId; until: number; claimed: string[] }
  | { kind: 'shiftingEarth'; closed: [ZoneId, ZoneId][]; opened: [ZoneId, ZoneId][]; until: number }
  | { kind: 'greatExchange'; moves: { player: string; from: ZoneId; to: ZoneId }[]; until: number };

export type MajorEventKind = MajorEvent['kind'];

export interface Banner {
  id: number;
  kind: MajorEventKind | 'incident' | 'eventEnd' | 'season' | 'wildlife';
  title: string;
  body: string;
  at: number;
}

export interface Caravan {
  zone: ZoneId;
  /** Set while sailing. */
  to: ZoneId | null;
  departAt: number;
  arriveAt: number;
  stalled: string | null;
  goods: Partial<Record<MaterialId, number>>;
}

/** The planet's own simulation: runs whether or not anyone is watching. */
export interface WorldState {
  season: number;
  ecoAt: number;
  pressure: Record<ZoneId, number>;
  /** Pressure delivered along each flow on the last ecology tick, for display. */
  flowNow: number[];
  stock: Record<MaterialId, number>;
  standing: Record<FactionId, number>;
  caravan: Caravan;
  wildlife: Record<string, { zone: ZoneId; region: string }>;
  lastIncidentAt: number;
}

export interface GameState {
  screen: 'menu' | 'howto' | 'settings' | 'select' | 'lobby' | 'map' | 'zone' | 'activity' | 'guide' | 'end';
  me: IbaId | null;
  lobbySize: number;
  players: Player[];
  zones: Record<ZoneId, ZoneState>;
  routes: [ZoneId, ZoneId][];
  activeActivity: string | null;
  startedAt: number | null;
  now: number;
  home: Inventory;
  homeBuilt: boolean;
  log: LogEntry[];
  chat: ChatMessage[];
  requests: ActivityRequest[];
  trades: TradeOffer[];
  coop: CoopSession | null;
  incidents: { active: Partial<Record<ZoneId, Incident>> };
  events: { nextAt: number; queue: MajorEventKind[]; active: MajorEvent | null; count: number };
  banners: Banner[];
  world: WorldState;
  settings: { sound: boolean; reducedMotion: boolean };
}
