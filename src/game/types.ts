export type ZoneId = 'americas' | 'asia' | 'africa' | 'oceania' | 'antarctica' | 'europe';

export type MaterialId = 'seeds' | 'filters' | 'recyclers' | 'neutralisers' | 'parts' | 'habitat';

/** Each Iba collects one resource for the shared restoration. */
export type RoleId = 'water' | 'soil' | 'seeds' | 'sunlight' | 'nutrients' | 'wildlife';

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
  restingUntil: number | null;
  /** How much of their role's resource this Iba has collected (missing in older saves = 0). */
  collected?: number;
}

/** One piece of restoration work. Origin 'incident' tasks are added later and never replace base ones. */
export interface RestorationTask {
  id: string;
  label: string;
  material: MaterialId;
  required: number;
  contributed: number;
  origin: 'base' | 'incident';
  /** Seconds allowed once the task's clock starts (base tasks only). */
  limitS?: number;
  /** When the clock runs out; null until it's this task's turn on your chosen continent. */
  deadline?: number | null;
}

/** An Iba calling for help: one chosen Iba may leave their continent to come. */
export interface SosCall {
  id: number;
  from: string;
  to: string;
  zone: ZoneId;
  at: number;
  status: 'open' | 'accepted' | 'declined' | 'expired' | 'done';
  /** How many more things a simulated helper will do before heading home. */
  helpLeft: number;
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
  /** In an online game: the Iba this line is about ("You…"). Untagged lines are news for everyone. */
  who?: string;
}

export interface ChatMessage {
  id: number;
  at: number;
  /** Player id, or null for system notices such as resource exchanges. */
  from: string | null;
  kind: 'text' | 'preset' | 'emoji' | 'help' | 'system' | 'barter';
  text: string;
  zone?: ZoneId;
  /** A barter ask: one of `need` wanted, in exchange for one `give` (or `points` when give is null). */
  barter?: { need: MaterialId; give: MaterialId | null; points: number; open: boolean };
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
  /** Points the receiver pays for `give` instead of a material. */
  points?: number;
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

/** The major rule change: a temporary shortage of one material. */
export type MajorEvent = { kind: 'resourceShift'; material: MaterialId; until: number; claimed: string[] };

export type MajorEventKind = MajorEvent['kind'];

export interface Banner {
  id: number;
  kind: MajorEventKind | 'incident' | 'eventEnd' | 'season' | 'wildlife';
  title: string;
  body: string;
  at: number;
}

/** The planet's own simulation: runs whether or not anyone is watching. */
export interface WorldState {
  season: number;
  ecoAt: number;
  pressure: Record<ZoneId, number>;
  /** Pressure delivered along each flow on the last ecology tick, for display. */
  flowNow: number[];
  stock: Record<MaterialId, number>;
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
  homeBuilt: boolean;
  /** Why the game ended: Earth restored, the 20-minute clock ran out, or every Iba was downed. */
  endReason: 'restored' | 'time' | 'downed' | null;
  log: LogEntry[];
  chat: ChatMessage[];
  requests: ActivityRequest[];
  trades: TradeOffer[];
  coop: CoopSession | null;
  incidents: { active: Partial<Record<ZoneId, Incident>> };
  events: { nextAt: number; queue: MajorEventKind[]; active: MajorEvent | null; count: number };
  banners: Banner[];
  /** Mini-games the player has completed at least once this session (activity ids). */
  cleared: string[];
  /** The continent you chose: you can't travel elsewhere until its games and tasks are done. */
  lockedZone: ZoneId | null;
  /** The shop only shows a few random materials at a time, restocking on a timer. */
  shop: { offer: MaterialId[]; nextAt: number };
  /** Double or Nothing: a pending offer (offerAt), when the next comes, and the last outcome to show. */
  gamble: { offerAt: number | null; nextAt: number; result: { win: boolean; before: number; at: number } | null };
  sos: SosCall[];
  /** Answering an SOS: away from your chosen continent, whose task clock is paused since `since`. */
  helping: { sos: number; zone: ZoneId; since: number } | null;
  world: WorldState;
  settings: { sound: boolean; reducedMotion: boolean; music?: boolean; clicks?: boolean };
}
