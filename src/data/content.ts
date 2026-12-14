import type { ActivityDef, IbaId, MaterialId, RestorationTask, ZoneId } from '../game/types';

export interface IbaDef {
  id: IbaId;
  name: string;
  personality: string;
  hair: string;
  accent: string;
}

// Placeholder designs from the written brief until the six-Iba reference sheet is supplied.
// Artwork: public/ibas/*.png, cut from the supplied character sheet (reading order).
export const IBAS: IbaDef[] = [
  { id: 'hiba', name: 'Hiba', personality: 'Quick and fearless — the lightning clip says it all', hair: '#5a93d6', accent: '#f2c14e' },
  { id: 'siba', name: 'Siba', personality: 'Scrappy explorer with a scar from every zone', hair: '#5a93d6', accent: '#7bd389' },
  { id: 'shuba', name: 'Shuba', personality: 'Playful, never without the paw-print clip', hair: '#6cc3ee', accent: '#f6b8c8' },
  { id: 'giba', name: 'Giba', personality: 'Cuddly and steady, with round little buns', hair: '#6cc3ee', accent: '#9be3ff' },
  { id: 'miba', name: 'Miba', personality: 'Sweet-natured; braids her hair before every job', hair: '#5a93d6', accent: '#ff8fa3' },
  { id: 'viba', name: 'Viba', personality: 'Sleepy, serene and surprisingly wise', hair: '#8fb3d9', accent: '#b6e3c6' },
];

export const MATERIALS: Record<MaterialId, { name: string; icon: string; use: string }> = {
  seeds: { name: 'Seeds', icon: '🌱', use: 'Restore vegetation and forests' },
  filters: { name: 'Water filters', icon: '💧', use: 'Clean contaminated water' },
  recyclers: { name: 'Recyclers', icon: '♻️', use: 'Process accumulated waste' },
  neutralisers: { name: 'Chemical neutralisers', icon: '🧪', use: 'Address chemical contamination' },
  parts: { name: 'Repair parts', icon: '🔧', use: 'Repair infrastructure and machinery' },
  habitat: { name: 'Habitat materials', icon: '🪺', use: 'Rebuild animal habitats' },
};

export const MATERIAL_IDS = Object.keys(MATERIALS) as MaterialId[];

export interface ZoneDef {
  id: ZoneId;
  name: string;
  crisis: string;
  mood: string;
  /** Map position, percent of the globe box. */
  pos: { x: number; y: number };
  palette: { sky: string; ground: string; water: string; dirty: string; leaf: string };
  baseTasks: Omit<RestorationTask, 'contributed' | 'origin'>[];
}

export const ZONES: Record<ZoneId, ZoneDef> = {
  americas: {
    id: 'americas', name: 'Americas', crisis: 'Water & marine pollution', mood: 'Aquatic and vibrant',
    pos: { x: 22, y: 42 },
    palette: { sky: '#8fd3f4', ground: '#f3d9a4', water: '#2fa3d6', dirty: '#5d6b4a', leaf: '#47b36b' },
    baseTasks: [
      { id: 'am-bay', label: 'Clean the bay', material: 'filters', required: 4 },
      { id: 'am-reef', label: 'Rebuild the reef', material: 'habitat', required: 3 },
    ],
  },
  asia: {
    id: 'asia', name: 'Asia', crisis: 'Waste & plastic pollution', mood: 'Urban and busy',
    pos: { x: 72, y: 34 },
    palette: { sky: '#f7c6a3', ground: '#b9b2a6', water: '#6aa9c9', dirty: '#7a6a55', leaf: '#59b36c' },
    baseTasks: [
      { id: 'as-landfill', label: 'Process the landfill', material: 'recyclers', required: 4 },
      { id: 'as-park', label: 'Green the city park', material: 'seeds', required: 2 },
    ],
  },
  africa: {
    id: 'africa', name: 'Africa', crisis: 'Drought & water scarcity', mood: 'Warm and expansive',
    pos: { x: 52, y: 50 },
    palette: { sky: '#ffd59a', ground: '#e8a960', water: '#5fb7d9', dirty: '#b07b45', leaf: '#8cc34a' },
    baseTasks: [
      { id: 'af-pump', label: 'Repair the village pump', material: 'parts', required: 3 },
      { id: 'af-oasis', label: 'Revive the oasis', material: 'filters', required: 2 },
      { id: 'af-savanna', label: 'Replant the savanna', material: 'seeds', required: 2 },
    ],
  },
  oceania: {
    id: 'oceania', name: 'Oceania', crisis: 'Deforestation & habitat loss', mood: 'Lush and wild',
    pos: { x: 80, y: 68 },
    palette: { sky: '#b6e3c6', ground: '#9a7b4f', water: '#3bb3b0', dirty: '#6b5a40', leaf: '#2f9e55' },
    baseTasks: [
      { id: 'oc-forest', label: 'Regrow the rainforest', material: 'seeds', required: 4 },
      { id: 'oc-nests', label: 'Rebuild bird nests', material: 'habitat', required: 3 },
    ],
  },
  antarctica: {
    id: 'antarctica', name: 'Antarctica', crisis: 'Melting ice & climate change', mood: 'Icy and fragile',
    pos: { x: 46, y: 80 },
    palette: { sky: '#dff3ff', ground: '#f4fbff', water: '#5fa8d9', dirty: '#8aa3b5', leaf: '#9ad1e8' },
    baseTasks: [
      { id: 'an-colony', label: 'Shelter the penguin colony', material: 'habitat', required: 3 },
      { id: 'an-station', label: 'Fix the ice monitoring station', material: 'parts', required: 2 },
    ],
  },
  europe: {
    id: 'europe', name: 'Europe', crisis: 'Industrial & chemical pollution', mood: 'Industrial and mysterious',
    pos: { x: 46, y: 18 },
    palette: { sky: '#c9c4dd', ground: '#8f8a7e', water: '#6f9fb8', dirty: '#7f8f3a', leaf: '#6fbf73' },
    baseTasks: [
      { id: 'eu-river', label: 'Neutralise the river', material: 'neutralisers', required: 4 },
      { id: 'eu-plant', label: 'Repair the old plant', material: 'parts', required: 2 },
    ],
  },
};

export const ZONE_IDS = Object.keys(ZONES) as ZoneId[];

/** Starting routes between zones. Shifting Earth (Phase 4) will change these. */
export const START_ROUTES: [ZoneId, ZoneId][] = [
  ['americas', 'europe'],
  ['americas', 'antarctica'],
  ['americas', 'oceania'],
  ['europe', 'asia'],
  ['europe', 'africa'],
  ['asia', 'africa'],
  ['asia', 'oceania'],
  ['africa', 'antarctica'],
  ['oceania', 'antarctica'],
];

const ACTIVITY_REGION: Record<string, string> = {
  'fish-or-plastic': 'am-reef', 'turtle-rescue': 'am-reef', 'fish-food': 'am-reef', 'water-gates': 'am-delta', 'water-saving': 'am-delta', 'whale-cleaning': 'am-deep',
  'waste-sorting': 'as-landfill', 'landfill-escape': 'as-landfill', 'garbage-monster': 'as-city', 'catch-rubbish': 'as-river',
  'repair-pump': 'af-village', 'water-carrier': 'af-village', 'beat-heat': 'af-dunes', 'last-water': 'af-oasis',
  'plant-forest': 'oc-clearcut', 'build-nest': 'oc-canopy', 'hidden-wildlife': 'oc-canopy',
  'ice-path': 'an-shelf', 'melting-platforms': 'an-shelf', 'habitat-match': 'an-station', 'ice-stacking': 'an-station', 'save-chicks': 'an-colony', 'egg-balance': 'an-colony',
  'chemical-matching': 'eu-river', 'find-contaminant': 'eu-river', 'factory-shutdown': 'eu-works', 'toxic-countdown': 'eu-works',
};

const A = (
  zone: ZoneId, id: string, name: string, blurb: string, timing: ActivityDef['timing'],
  opts: Partial<Pick<ActivityDef, 'coop' | 'reward' | 'implemented'>> = {},
): ActivityDef => ({
  id, zone, name, blurb, timing, region: ACTIVITY_REGION[id],
  coop: opts.coop ?? false,
  heartOnFail: timing === 'timed',
  reward: opts.reward ?? 25,
  implemented: opts.implemented ?? false,
});

export const ACTIVITIES: ActivityDef[] = [
  A('americas', 'fish-or-plastic', 'Fish or Plastic', 'Tap the real fish, leave the bottles. Quick eyes!', 'timed', { implemented: true, reward: 30 }),
  A('americas', 'turtle-rescue', 'Turtle Rescue', 'Guide turtles through nets and rubbish.', 'goal'),
  A('americas', 'water-gates', 'Water Gates', 'Redirect contaminated water away from reservoirs.', 'goal', { coop: true }),
  A('americas', 'whale-cleaning', 'Whale Cleaning', 'Remove plastic and slime from a giant whale.', 'relaxed', { coop: true }),
  A('americas', 'water-saving', 'Water-Saving Prompts', 'Finish a task using as few water prompts as possible.', 'goal'),
  A('americas', 'fish-food', 'Fish Food', 'Help fish choose natural food over plastic.', 'relaxed'),

  A('asia', 'waste-sorting', 'Waste Sorting', 'Sort glass, paper, plastic and metal before time runs out.', 'timed', { implemented: true, reward: 30, coop: true }),
  A('asia', 'landfill-escape', 'Landfill Escape', 'Dodge falling rubbish across the landfill.', 'goal'),
  A('asia', 'garbage-monster', 'Garbage Monster', 'Outrun a garbage monster through a collapsing city.', 'timed'),
  A('asia', 'catch-rubbish', 'Catch the Rubbish', 'Catch falling rubbish in a giant bin.', 'relaxed', { coop: true }),

  A('africa', 'repair-pump', 'Repair the Pump', 'Tap in rhythm to bring the old pump back to life.', 'goal', { implemented: true, reward: 25 }),
  A('africa', 'water-carrier', 'The Water Carrier', 'Carry a water pot across the dunes without spilling.', 'goal'),
  A('africa', 'beat-heat', 'Beat the Heat', 'Shelter from heat rays behind rocks and trees.', 'timed'),
  A('africa', 'last-water', 'The Last Water Source', 'Reach the spring past rocks and sand pits.', 'goal'),

  A('oceania', 'plant-forest', 'Plant a Forest', 'Plant saplings in the marked soil, at your own pace.', 'relaxed', { implemented: true, reward: 20, coop: true }),
  A('oceania', 'build-nest', 'Build a Nest', 'Catch good twigs, reject the junk.', 'goal'),
  A('oceania', 'hidden-wildlife', 'Hidden Wildlife', 'Find animals hiding behind rocks, logs and bushes.', 'relaxed', { coop: true }),

  A('antarctica', 'ice-path', 'Ice Path', 'Slide ice blocks to make a path for the penguin.', 'goal', { implemented: true, reward: 30 }),
  A('antarctica', 'habitat-match', 'Habitat Match', 'Match polar animals to their habitats.', 'relaxed'),
  A('antarctica', 'save-chicks', 'Save the Chicks', 'Keep chicks safe on a shrinking platform.', 'timed', { coop: true }),
  A('antarctica', 'melting-platforms', 'Melting Platforms', 'Hop across platforms that melt behind you.', 'goal'),
  A('antarctica', 'egg-balance', 'Penguin Egg Balance', 'Balance an egg across a slippery bridge.', 'goal'),
  A('antarctica', 'ice-stacking', 'Ice Stacking', 'Stack ice cubes into a stable tower.', 'relaxed'),

  A('europe', 'chemical-matching', 'Chemical Matching', 'Pair each chemical with its safe containment.', 'goal', { implemented: true, reward: 30 }),
  A('europe', 'factory-shutdown', 'Factory Shutdown', 'Solve puzzles to shut down a failing plant.', 'goal', { coop: true }),
  A('europe', 'find-contaminant', 'Find the Contaminant', 'Use clues to spot the leaking container.', 'relaxed'),
  A('europe', 'toxic-countdown', 'Toxic Countdown', 'Three quick puzzles before the gas spreads.', 'timed'),
];

/** Recurring environmental incidents: new work added to a zone, never replacing earlier progress. */
export const INCIDENTS: Record<ZoneId, { label: string; warning: string; material: MaterialId; required: number }> = {
  americas: { label: 'Contain the oil spill', warning: 'A new oil spill is spreading along the coast.', material: 'filters', required: 4 },
  asia: { label: 'Clear the new plastic drift', warning: 'Plastic waste is piling up again in the city.', material: 'recyclers', required: 4 },
  africa: { label: 'Revive the dried-up well', warning: 'A water source has dried up.', material: 'parts', required: 3 },
  oceania: { label: 'Replant the storm-damaged grove', warning: 'Vegetation has been damaged.', material: 'seeds', required: 4 },
  antarctica: { label: 'Stabilise the ice shelf', warning: 'An ice shelf is becoming unstable.', material: 'habitat', required: 3 },
  europe: { label: 'Neutralise the chemical leak', warning: 'A chemical leak has appeared.', material: 'neutralisers', required: 4 },
};

export const PRESET_MESSAGES = [
  'Need help here!',
  'On my way!',
  'Anyone have spare materials?',
  'Nice work! 🌱',
  'Something interesting over here…',
  'Trust me on this one 😉',
  'Can’t right now, sorry!',
  'Thank you!',
];

export const EMOJI_REACTIONS = ['👍', '💚', '😂', '😮', '🙏', '🎉'];
