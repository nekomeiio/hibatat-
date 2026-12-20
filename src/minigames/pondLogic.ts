/**
 * Save the Pond: the rules (one hidden word, four mistakes) and the crane rig's physics.
 * Pure code with no DOM, so it can be tested on its own.
 */

export const MAX_MISSES = 4;

export interface Entry { word: string; hint: string }

/**
 * The full list as written. Each word has its original clue first, then riddles; one is picked
 * at random each play. Only 5–9 letter words without spaces are played (see PLAYABLE).
 */
export const WORDS: { word: string; hints: string[] }[] = [
  { word: 'RECYCLE', hints: ['Give waste a second life',
    'I turn old bottles into new ones and cans into cans again. What do I do?',
    'Three arrows chasing each other in a circle are my sign.',
    "Don't throw it away — sort it so it can be made into something new."] },
  { word: 'COMPOST', hints: ['Turns food scraps into soil food',
    'Banana peels and apple cores go in; rich dark earth comes out. What am I?',
    'Worms and tiny microbes do my work in a heap at the bottom of the garden.',
    "Gardeners call me 'black gold', made from yesterday's leftovers."] },
  { word: 'PLASTIC', hints: ['A material that takes centuries to break down',
    'I can be a bottle, a bag or a straw — and I can outlive your great-great-grandchildren.',
    'Turtles sometimes mistake me for jellyfish when I float in the sea.',
    'Light, cheap and everywhere, but nature can barely break me down.'] },
  { word: 'LANDFILL', hints: ['Where trash is buried',
    'A giant hole where rubbish goes to be covered up, not to disappear.',
    'Bin lorries empty here, and the pile grows into a hill of waste.',
    'The less you throw away, the slower I fill up.'] },
  { word: 'POLLUTION', hints: ['Harmful stuff in air, water or soil',
    'Smog in the sky, oil in the sea, litter on the land — they are all me.',
    'I make rivers murky and skies grey. Cleaning me up saves the planet.',
    "When something dirty gets where it doesn't belong, you've found me."] },
  { word: 'MONSOON', hints: ['Seasonal rains across Asia',
    'Every summer I sweep in from the ocean and flood the rice fields with rain.',
    'Farmers wait for me; umbrellas fear me.',
    'A wind that changes direction with the seasons and brings heavy rain.'] },
  { word: 'MANGROVE', hints: ['Coastal trees that protect shorelines',
    'I stand on stilt-like roots in salty water where the land meets the sea.',
    'Baby fish hide among my roots, and I shield the coast from big waves.',
    'A tree that is happy with its feet in the sea.'] },
  { word: 'GANGES', hints: ['A sacred river of India',
    'I flow from the Himalayas down across India to the Bay of Bengal.',
    'Rare river dolphins swim in me, and millions hold me sacred.',
    'Pilgrims bathe in me at Varanasi, one of the oldest cities on Earth.'] },
  { word: 'MEKONG', hints: ['A river that flows through six countries',
    'I start in Tibet and reach the sea in Vietnam, passing six countries.',
    'Floating markets bob along my delta, and giant catfish swim in me.',
    "Southeast Asia's longest river."] },
  { word: 'BAMBOO', hints: ["Fast-growing giant grass, a panda's food",
    "I'm a grass, but I can grow taller than a house — sometimes almost a metre a day!",
    'Pandas munch me all day long.',
    'Hollow, jointed and strong, people build houses, bikes and even toothbrushes from me.'] },
  { word: 'TIGER', hints: ['A big striped cat of Asian forests',
    'The biggest cat in the world, and no two of us share the same stripes.',
    "Unlike most cats, I love a swim. I'm the national animal of India.",
    'Orange with black stripes, I prowl the forests and mangroves of Asia.'] },
  { word: 'ORANGUTAN', hints: ["A red-haired ape of Borneo's rainforests",
    "My name means 'person of the forest' in Malay.",
    'I swing through the treetops of Borneo and Sumatra and build a new leafy bed every night.',
    'A gentle red-haired ape whose home is shrinking as forests are cut down.'] },
  { word: 'LOTUS', hints: ['A flower that rises clean from muddy water',
    'My roots sit in the mud, yet my petals open spotless above the pond.',
    'Water droplets roll right off my leaves, taking the dirt with them.',
    "I'm the national flower of India and Vietnam, and I float on still ponds."] },
  { word: 'HIMALAYA', hints: ["The world's highest mountain range",
    'Mount Everest is my tallest peak.',
    "My name means 'home of snow', and great rivers like the Ganges start in my glaciers.",
    'A huge wall of mountains between India and Tibet, where snow leopards roam.'] },
  { word: 'RAINFOREST', hints: ['A dense, wet forest full of life'] },
  { word: 'SOLAR', hints: ['Energy from the sun',
    'Panels on the roof catch me to make clean electricity.',
    'This kind of power is free every sunny morning and never runs out.',
    'The word for anything that comes from the sun.'] },
  { word: 'WETLAND', hints: ['Marshy land that filters water',
    "I'm soggy ground where frogs croak, birds wade and reeds grow tall.",
    "I soak up floods like a giant sponge and clean the water that passes through.",
    "Marshes, swamps and bogs are all kinds of me."] },
  { word: 'PADDY', hints: ['A flooded field where rice grows',
    'Farmers flood me with water so the rice can grow.',
    'Climbing hillsides in green steps, I feed half the world.',
    'A muddy, watery field where a staple grain is planted by hand.'] },
];
export const PLAYABLE = WORDS.filter((e) => /^[A-Z]{5,9}$/.test(e.word));

/** Any word but `last`, so the same word never comes up twice in a row, with one of its clues. */
export function pickWord(last: string | null, r: () => number = Math.random): Entry {
  const pool = PLAYABLE.filter((e) => e.word !== last);
  const e = pool[Math.min(pool.length - 1, Math.floor(r() * pool.length))];
  return { word: e.word, hint: e.hints[Math.min(e.hints.length - 1, Math.floor(r() * e.hints.length))] };
}

export type Outcome = 'hit' | 'miss' | 'repeat' | 'ignored';
export type Reason = 'word' | 'misses' | 'time';

export class PondGame {
  readonly word: string;
  readonly hint: string;
  readonly guessed = new Set<string>();
  readonly misses: string[] = [];
  over: null | 'won' | 'lost' = null;
  reason: Reason | null = null;
  ev: { win?: () => void; lose?: (why: Reason) => void } = {};

  constructor(e: Entry) {
    this.word = e.word;
    this.hint = e.hint;
  }

  shown(i: number) { return this.guessed.has(this.word[i]); }
  solved() { return [...this.word].every((c) => this.guessed.has(c)); }
  get left() { return MAX_MISSES - this.misses.length; }

  guess(key: string): Outcome {
    if (this.over) return 'ignored';
    const c = key.toUpperCase();
    if (!/^[A-Z]$/.test(c)) return 'ignored';
    if (this.guessed.has(c)) return 'repeat';
    this.guessed.add(c);
    if (this.word.includes(c)) {
      if (this.solved()) this.end('won', 'word');
      return 'hit';
    }
    this.misses.push(c);
    if (this.misses.length >= MAX_MISSES) this.end('lost', 'misses');
    return 'miss';
  }

  timeUp() { if (!this.over) this.end('lost', 'time'); }

  private end(o: 'won' | 'lost', why: Reason) {
    this.over = o;
    this.reason = why;
    if (o === 'won') this.ev.win?.(); else this.ev.lose?.(why);
  }
}

/* ------------------------------------------------------------------ */
/* The crane rig. World units are px of a 1000 × 900 scene.             */
/* ------------------------------------------------------------------ */

export const RIG = {
  w: 1000, h: 900,
  pivotX: 560, pivotY: 160,   // where the cable leaves the boom's lower pulley
  rope0: 30,                  // cable length at the start
  step: 40,                   // each mistake lowers the load this much (4 equal steps)
  hookHang: 72,               // cable end → the hook's hanging point
  loadAnchor: 8,              // the load's loop → its top
  loadH: 190,                 // load height (drawn)
  loadMid: 105,               // hanging point → the load's centre of mass
  surfaceY: 755,              // the water's surface where the load lands
  g: 2000,                    // gravity, px/s²
  lowerTime: 0.75,            // seconds for one eased step
};
/** The cable length after `k` steps. */
export const ropeAt = (k: number) => RIG.rope0 + RIG.step * k;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export type Phase = 'hang' | 'falling' | 'water' | 'lifting' | 'away';

export interface FreeLoad { x: number; y: number; vx: number; vy: number; rot: number; vr: number; t: number }

export class Rig {
  steps = 0;                  // steps asked for (= mistakes)
  rope = RIG.rope0;
  private from = RIG.rope0;
  private to = RIG.rope0;
  private t = 1;              // progress of the current lowering, 0 → 1
  private dur = RIG.lowerTime;
  ropeV = 0;
  theta = 0;                  // the cable's angle from straight down (+ = swung right)
  omega = 0;
  flex = 0;                   // the boom's sideways give, px
  flexV = 0;
  craneX = 0;                 // how far the crane has driven (win)
  craneV = 0;
  phase: Phase = 'hang';
  load: FreeLoad | null = null;
  time = 0;
  splashAt = -1;
  awayAt = -1;
  private releaseWhenDown = false;
  private lastPivotV = 0;
  ev: { splash?: (x: number, y: number, speed: number) => void; release?: () => void; away?: () => void; brake?: () => void } = {};

  get pivotX() { return RIG.pivotX + this.craneX + this.flex; }
  get lowering() { return this.t < 1; }

  /** One more mistake: lower one equal step. The fourth one lets the load go once it is down. */
  lower(fast = false) {
    if (this.phase !== 'hang' || this.steps >= 4) return;
    this.steps++;
    this.from = this.rope;
    this.to = ropeAt(this.steps);
    this.t = 0;
    this.dur = fast ? 0.32 : RIG.lowerTime;
    if (this.steps >= 4) this.releaseWhenDown = true;
  }
  /** Time ran out: drop the rest of the way, then let go. */
  dropAll() {
    if (this.phase !== 'hang') return;
    this.steps = 4;
    this.from = this.rope;
    this.to = ropeAt(4);
    this.t = 0;
    this.dur = 0.6;
    this.releaseWhenDown = true;
  }
  /** Word solved: reel the load up and drive it away. */
  lift() {
    if (this.phase !== 'hang') return;
    this.phase = 'lifting';
    this.releaseWhenDown = false;
    this.from = this.rope;
    this.to = 6;
    this.t = 0;
    this.dur = 1.0;
  }

  /** The hook's hanging point (where the load's loop sits). */
  hangPoint() {
    const a = this.rope + RIG.hookHang;
    return { x: this.pivotX + a * Math.sin(this.theta), y: RIG.pivotY + a * Math.cos(this.theta) };
  }

  update(dt: number) {
    this.time += dt;
    const g = RIG.g;
    // cable: eased length change
    const prevRope = this.rope;
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.dur);
      this.rope = this.from + (this.to - this.from) * easeInOut(this.t);
      if (this.t >= 1) {
        // the brake catches: the boom gives a little and the load swings off true
        const dir = this.steps % 2 ? 1 : -1;
        this.flexV += dir * (this.phase === 'lifting' ? 60 : 110);
        this.omega += dir * (this.phase === 'lifting' ? 0.12 : 0.2 + this.steps * 0.02);
        this.ev.brake?.();
        if (this.releaseWhenDown && this.phase === 'hang') this.release();
        else if (this.phase === 'lifting') { this.phase = 'away'; this.awayAt = this.time; }
      }
    }
    this.ropeV = (this.rope - prevRope) / Math.max(dt, 1e-6);

    // boom flex: a stiff damped spring
    const fa = -260 * this.flex - 9 * this.flexV;
    this.flexV += fa * dt;
    this.flex += this.flexV * dt;
    // driving away: speed up to the left
    if (this.phase === 'away' && this.craneX > -1600) {
      // pulls away gently: the push builds up over most of a second, so the load only sways a little
      const a = 320 * Math.min(1, (this.time - this.awayAt) / 0.9);
      this.craneV = Math.max(-1000, this.craneV - a * dt);
      this.craneX += this.craneV * dt;
      if (this.craneX < -1300 && this.ev.away) { const f = this.ev.away; this.ev.away = undefined; f(); }
    }
    const pivotV = this.flexV + this.craneV;
    const pivotA = (pivotV - this.lastPivotV) / Math.max(dt, 1e-6);
    this.lastPivotV = pivotV;

    if (this.phase === 'hang' || this.phase === 'lifting' || this.phase === 'away') {
      // pendulum with a moving pivot and a changing length (sub-stepped for stability)
      const n = Math.max(1, Math.ceil(dt / (1 / 240)));
      const h = dt / n;
      const Lc = this.rope + RIG.hookHang + RIG.loadMid;
      const breeze = this.phase === 'hang' ? 0.35 * Math.sin(this.time * 0.9) + 0.2 * Math.sin(this.time * 2.3) : 0;
      for (let i = 0; i < n; i++) {
        const acc = -(g / Lc) * Math.sin(this.theta)
          - (pivotA / Lc) * Math.cos(this.theta)
          - (2 * this.ropeV / Lc) * this.omega
          - 0.4 * this.omega
          + breeze / Lc * 4;
        this.omega += acc * h;
        this.theta += this.omega * h;
      }
      return;
    }

    const L = this.load;
    if (!L) return;
    L.t += dt;
    if (this.phase === 'falling') {
      // free fall: real acceleration, a little air drag, keeps its spin
      L.vy += g * dt;
      L.vx *= Math.exp(-0.4 * dt);
      L.x += L.vx * dt;
      L.y += L.vy * dt;
      L.rot += L.vr * dt;
      const mid = L.y + RIG.loadAnchor + RIG.loadMid * 0.75;
      if (mid >= RIG.surfaceY) {
        this.phase = 'water';
        this.splashAt = this.time;
        this.ev.splash?.(L.x, RIG.surfaceY, Math.hypot(L.vx, L.vy));
        L.vy *= 0.45;            // the water takes most of the hit
        L.vx *= 0.3;
        L.vr *= 0.4;
      }
      return;
    }
    // in the water: buoyancy pushes back by how deep it is, and the net fills, so it slowly sinks
    const sinceSplash = this.time - this.splashAt;
    const eq = 40 + 120 * Math.min(1, Math.max(0, (sinceSplash - 1.2) / 4)) ** 1.4;  // the depth it floats at
    const depth = L.y + RIG.loadAnchor + RIG.loadMid * 0.75 - RIG.surfaceY;
    const ay = g * (1 - depth / eq) - 3.2 * L.vy;
    L.vy += ay * dt;
    L.y += L.vy * dt;
    L.vx *= Math.exp(-3 * dt);
    L.x += L.vx * dt;
    L.vr += (-28 * L.rot - 3 * L.vr) * dt;
    L.rot += L.vr * dt;
  }

  /** Let the load go from the hook, carrying on with the speed it had. */
  private release() {
    this.phase = 'falling';
    const a = this.rope + RIG.hookHang;
    const p = this.hangPoint();
    const pv = this.flexV + this.craneV;
    this.load = {
      x: p.x, y: p.y,
      vx: pv + a * this.omega * Math.cos(this.theta) + this.ropeV * Math.sin(this.theta),
      vy: -a * this.omega * Math.sin(this.theta) + this.ropeV * Math.cos(this.theta),
      rot: -this.theta, vr: -this.omega * 0.8, t: 0,
    };
    this.ev.release?.();
  }
}
