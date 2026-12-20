import type { ActivityDef, IbaId, MaterialId, RestorationTask, ZoneId, RoleId } from '../game/types';
import { MATERIAL_PRICE, TASK_TIME_BASE_S, TASK_TIME_PER_POINT_S } from './balance';

export interface IbaDef {
  id: IbaId;
  name: string;
  personality: string;
  hair: string;
  accent: string;
}

// Placeholder designs from the written brief until the six-Iba reference sheet is supplied.
// Artwork: public/ibas/*.png, from the supplied transparent character PNGs.
export const IBAS: IbaDef[] = [
  { id: 'hiba', name: 'Hiba', personality: 'Cuddly and steady, with round little space buns', hair: '#6cc3ee', accent: '#9be3ff' },
  { id: 'siba', name: 'Siba', personality: 'Playful, never without the paw-print clip', hair: '#6cc3ee', accent: '#f6b8c8' },
  { id: 'shuba', name: 'Shuba', personality: 'Quick and fearless — the lightning clip says it all', hair: '#5a93d6', accent: '#f2c14e' },
  { id: 'giba', name: 'Giba', personality: 'Sweet-natured, with a heart mark and a neat braid', hair: '#5a93d6', accent: '#ff8fa3' },
  { id: 'miba', name: 'Miba', personality: 'Scrappy explorer with a scar from every zone', hair: '#5a93d6', accent: '#7bd389' },
  { id: 'viba', name: 'Viba', personality: 'Sleepy, serene and surprisingly wise', hair: '#8fb3d9', accent: '#b6e3c6' },
];

/** The six roles: every Iba collects one resource, and all of it fills the same Earth health meter. */
export const ROLES: Record<RoleId, { name: string; icon: string; does: string }> = {
  water: { name: 'Water', icon: '💧', does: 'Collects water to hydrate the habitat' },
  soil: { name: 'Soil', icon: '🟫', does: 'Collects fertile soil to rebuild the land' },
  seeds: { name: 'Seeds', icon: '🌱', does: 'Collects seeds to regrow vegetation' },
  sunlight: { name: 'Sunlight', icon: '☀️', does: 'Collects sunlight energy to support plant growth' },
  nutrients: { name: 'Nutrients', icon: '🍂', does: 'Collects organic nutrients to improve soil health' },
  wildlife: { name: 'Wildlife', icon: '🦋', does: 'Collects biodiversity tokens to encourage wildlife' },
};
/** Which Iba plays which role (each one suits its personality). */
export const IBA_ROLE: Record<IbaId, RoleId> = {
  hiba: 'water', siba: 'wildlife', shuba: 'sunlight', giba: 'seeds', miba: 'soil', viba: 'nutrients',
};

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
  /** The continent's task pool. A few are drawn at random each game. */
  tasks: Omit<RestorationTask, 'contributed' | 'origin'>[];
}

export const ZONES: Record<ZoneId, ZoneDef> = {
  americas: {
    id: 'americas', name: 'America', crisis: 'Water & marine pollution', mood: 'Aquatic and vibrant',
    pos: { x: 22, y: 42 },
    palette: { sky: '#8fd3f4', ground: '#f3d9a4', water: '#2fa3d6', dirty: '#5d6b4a', leaf: '#47b36b' },
    tasks: [
      { id: 'am-reef', label: 'Rebuild the reef', material: 'habitat', required: 3 },
      { id: 'am-bay', label: 'Clean the bay', material: 'filters', required: 4 },
      { id: 'am-mangrove', label: 'Replant the mangroves', material: 'seeds', required: 3 },
      { id: 'am-nets', label: 'Haul out ghost nets', material: 'recyclers', required: 3 },
      { id: 'am-harbour', label: 'Fix the harbour pumps', material: 'parts', required: 2 },
      { id: 'am-runoff', label: 'Neutralise farm runoff', material: 'neutralisers', required: 2 },
    ],
  },
  asia: {
    id: 'asia', name: 'Asia', crisis: 'Waste & plastic pollution', mood: 'Urban and busy',
    pos: { x: 72, y: 34 },
    palette: { sky: '#f7c6a3', ground: '#b9b2a6', water: '#6aa9c9', dirty: '#7a6a55', leaf: '#59b36c' },
    tasks: [
      { id: 'as-landfill', label: 'Process the landfill', material: 'recyclers', required: 4 },
      { id: 'as-park', label: 'Green the city park', material: 'seeds', required: 3 },
      { id: 'as-river', label: 'Clean the city river', material: 'filters', required: 3 },
      { id: 'as-smoke', label: 'Scrub the factory smoke', material: 'neutralisers', required: 2 },
      { id: 'as-sorter', label: 'Repair the sorting line', material: 'parts', required: 3 },
      { id: 'as-roofs', label: 'Put up rooftop bird boxes', material: 'habitat', required: 2 },
    ],
  },
  africa: {
    id: 'africa', name: 'Africa', crisis: 'Drought & water scarcity', mood: 'Warm and expansive',
    pos: { x: 52, y: 50 },
    palette: { sky: '#ffd59a', ground: '#e8a960', water: '#5fb7d9', dirty: '#b07b45', leaf: '#8cc34a' },
    tasks: [
      { id: 'af-pump', label: 'Repair the village pump', material: 'parts', required: 3 },
      { id: 'af-oasis', label: 'Revive the oasis', material: 'filters', required: 2 },
      { id: 'af-savanna', label: 'Replant the savanna', material: 'seeds', required: 3 },
      { id: 'af-shade', label: 'Build shade for the herds', material: 'habitat', required: 3 },
      { id: 'af-waste', label: 'Clear the village waste', material: 'recyclers', required: 2 },
      { id: 'af-soil', label: 'Cleanse the poisoned soil', material: 'neutralisers', required: 2 },
    ],
  },
  oceania: {
    id: 'oceania', name: 'Oceania', crisis: 'Deforestation & habitat loss', mood: 'Lush and wild',
    pos: { x: 80, y: 68 },
    palette: { sky: '#b6e3c6', ground: '#9a7b4f', water: '#3bb3b0', dirty: '#6b5a40', leaf: '#2f9e55' },
    tasks: [
      { id: 'oc-forest', label: 'Regrow the rainforest', material: 'seeds', required: 4 },
      { id: 'oc-nests', label: 'Rebuild bird nests', material: 'habitat', required: 3 },
      { id: 'oc-creek', label: 'Clear the muddy creek', material: 'filters', required: 2 },
      { id: 'oc-roads', label: 'Close the old logging roads', material: 'parts', required: 2 },
      { id: 'oc-camp', label: 'Clean up the loggers\' camp', material: 'recyclers', required: 3 },
      { id: 'oc-spray', label: 'Neutralise the weed spray', material: 'neutralisers', required: 2 },
    ],
  },
  antarctica: {
    id: 'antarctica', name: 'Antarctica', crisis: 'Melting ice & climate change', mood: 'Icy and fragile',
    pos: { x: 46, y: 80 },
    palette: { sky: '#dff3ff', ground: '#f4fbff', water: '#5fa8d9', dirty: '#8aa3b5', leaf: '#9ad1e8' },
    tasks: [
      { id: 'an-station', label: 'Fix the ice monitoring station', material: 'parts', required: 2 },
      { id: 'an-colony', label: 'Shelter the penguin colony', material: 'habitat', required: 3 },
      { id: 'an-fuel', label: 'Clean up the fuel spill', material: 'neutralisers', required: 3 },
      { id: 'an-melt', label: 'Filter the meltwater', material: 'filters', required: 2 },
      { id: 'an-debris', label: 'Clear expedition debris', material: 'recyclers', required: 3 },
      { id: 'an-moss', label: 'Protect the moss beds', material: 'seeds', required: 2 },
    ],
  },
  europe: {
    id: 'europe', name: 'Europe', crisis: 'Industrial & chemical pollution', mood: 'Industrial and mysterious',
    pos: { x: 46, y: 18 },
    palette: { sky: '#c9c4dd', ground: '#8f8a7e', water: '#6f9fb8', dirty: '#7f8f3a', leaf: '#6fbf73' },
    tasks: [
      { id: 'eu-plant', label: 'Repair the old plant', material: 'parts', required: 2 },
      { id: 'eu-river', label: 'Neutralise the river', material: 'neutralisers', required: 4 },
      { id: 'eu-canal', label: 'Filter the canal', material: 'filters', required: 3 },
      { id: 'eu-woods', label: 'Replant the old woods', material: 'seeds', required: 3 },
      { id: 'eu-scrap', label: 'Recycle the scrapyard', material: 'recyclers', required: 3 },
      { id: 'eu-bats', label: 'Make roosts for the bats', material: 'habitat', required: 2 },
    ],
  },
};

export const ZONE_IDS = Object.keys(ZONES) as ZoneId[];

/** How long a continent task gives you: pricier materials and bigger orders get more time. */
export const taskLimitS = (t: Pick<RestorationTask, 'material' | 'required'>) =>
  TASK_TIME_BASE_S + t.required * MATERIAL_PRICE[t.material] * TASK_TIME_PER_POINT_S;

/** Routes between zones. */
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
  'fish-or-plastic': 'am-reef', 'water-saving': 'am-delta', 'whale-cleaning': 'am-deep',
  'waste-sorting': 'as-landfill', 'landfill-escape': 'as-landfill', 'garbage-monster': 'as-city', 'save-pond': 'as-river',
  'repair-pump': 'af-village', 'water-carrier': 'af-village', 'save-soil': 'af-oasis',
  'plant-forest': 'oc-clearcut', 'build-nest': 'oc-canopy', 'grow-garden': 'oc-clearcut',
  'melting-platforms': 'an-shelf', 'ice-stacking': 'an-station', 'save-chicks': 'an-colony',
  'chemical-matching': 'eu-river', 'chemical-tubes': 'eu-works', 'solar-light': 'eu-hills',
};

const A = (
  zone: ZoneId, id: string, name: string, blurb: string, timing: ActivityDef['timing'],
  opts: Partial<Pick<ActivityDef, 'coop' | 'reward' | 'implemented'>> = {},
): ActivityDef => ({
  id, zone, name, blurb, timing, region: ACTIVITY_REGION[id],
  coop: opts.coop ?? false,
  // Losing any mini-game costs a heart.
  heartOnFail: true,
  reward: opts.reward ?? 25,
  implemented: opts.implemented ?? true,
});

export const ACTIVITIES: ActivityDef[] = [
  A('americas', 'fish-or-plastic', 'Fish or Plastic', 'Tap the plastic bottles, leave the fish. Quick eyes!', 'timed', { implemented: true, reward: 30 }),
  A('americas', 'whale-cleaning', 'Whale Cleaning', 'Swipe, tap, pull and scrub rubbish out of a whale\'s mouth.', 'relaxed', { coop: true }),
  A('americas', 'water-saving', 'Water-Saving Prompts', 'Grow five plants with only 8 pours — don\'t drown them.', 'goal'),

  A('asia', 'waste-sorting', 'Waste Sorting', 'Flick rubbish into the right recycling bin.', 'timed', { implemented: true, reward: 30, coop: true }),
  A('asia', 'landfill-escape', 'Landfill Escape', 'Dodge falling rubbish across the landfill.', 'goal'),
  A('asia', 'garbage-monster', 'Garbage Monster', 'Outrun a garbage monster through a collapsing city.', 'timed'),
  A('asia', 'save-pond', 'Save the Pond', 'Guess the hidden word before the crane drops its garbage into the pond.', 'timed', { implemented: true, reward: 30 }),

  A('africa', 'repair-pump', 'Repair the Pump', 'Tap in rhythm to bring the old pump back to life.', 'goal', { implemented: true, reward: 25 }),
  A('africa', 'water-carrier', "Fill Don't Spill", 'Balance a full water pot across the rocks without spilling.', 'goal'),
  A('africa', 'save-soil', 'Save the Soil', 'Protect the farmland from drought and wind with sustainable farming.', 'timed', { implemented: true, reward: 30 }),

  A('oceania', 'plant-forest', 'Plant a Forest', 'Match the seedling cards in pairs to replant the forest.', 'goal', { implemented: true, reward: 25 }),
  A('oceania', 'build-nest', 'Build a Nest', 'Catch twigs, leaves and feathers; dodge the junk.', 'goal'),
  A('oceania', 'grow-garden', 'Grow the Garden', 'Slide matching plants together until a tomato plant grows.', 'timed', { implemented: true, reward: 30 }),

  A('antarctica', 'save-chicks', 'Save the Chicks', 'Keep chicks safe on a shrinking platform.', 'timed', { coop: true }),
  A('antarctica', 'melting-platforms', 'Melting Platforms', 'Hop across platforms that melt behind you.', 'goal'),
  A('antarctica', 'ice-stacking', 'Ice Stacking', 'Stack ice cubes into a stable tower.', 'relaxed'),

  A('europe', 'chemical-matching', 'Chemical Matching', 'Pair each chemical with its safe containment.', 'goal', { implemented: true, reward: 30 }),
  A('europe', 'chemical-tubes', 'Chemical Tubes', 'Pour the leaked chemicals between tubes until each holds just one.', 'timed', { implemented: true, reward: 30 }),
  A('europe', 'solar-light', 'Solar Panel Light', 'Turn the solar panels to bounce the light to the house of the same colour.', 'timed', { implemented: true, reward: 30 }),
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
  'Nice work! 🌱',
  'Thank you!',
];

export const EMOJI_REACTIONS = ['👍', '💚', '😂', '😮', '🙏', '🎉'];
