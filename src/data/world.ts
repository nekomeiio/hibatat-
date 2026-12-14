import type { MaterialId, ZoneId } from '../game/types';

// The world bible, as data. Everything the simulation does is explained by something written here.

export type Terrain = 'urban' | 'mud' | 'sand' | 'ice' | 'water' | 'forest' | 'rock' | 'grass';
export type Weather = 'clear' | 'rain' | 'storm' | 'snow' | 'heat' | 'fog';
export type GearId = 'iceGrips' | 'wadingBoots' | 'sunHood' | 'climbingKit' | 'haulHarness' | 'floatRaft';
export type FactionId = 'seedkeepers' | 'tinkerbots' | 'tidewatchers' | 'driftwood';

export const TERRAIN: Record<Terrain, { name: string; icon: string; cost: number; feel: string }> = {
  urban: { name: 'Rubble streets', icon: '🏚️', cost: 5, feel: 'Firm footing, but debris forces detours.' },
  grass: { name: 'Grassland', icon: '🌾', cost: 5, feel: 'Easy going. The best surface an Iba could ask for.' },
  forest: { name: 'Forest floor', icon: '🌳', cost: 7, feel: 'Roots and leaf litter slow small feet.' },
  sand: { name: 'Loose sand', icon: '🏜️', cost: 10, feel: 'Every step sinks; hauling here is exhausting.' },
  mud: { name: 'Mud & silt', icon: '🟫', cost: 11, feel: 'Sticky and slow. Heavy loads make it worse.' },
  ice: { name: 'Sea ice', icon: '🧊', cost: 9, feel: 'Low friction: quick to slide, hard to stop.' },
  rock: { name: 'Rock & rubble slopes', icon: '🪨', cost: 12, feel: 'Climbing burns energy fast.' },
  water: { name: 'Shallows', icon: '🌊', cost: 13, feel: 'Wading and swimming fight constant resistance.' },
};

export interface RegionDef {
  id: string;
  zone: ZoneId;
  name: string;
  terrain: Terrain;
  elevation: string;
  /** Physical details that tell the story without markers or text pop-ups. */
  observe: string[];
  history: string;
  water: string;
  wildlife: string;
  resources: string;
  danger: 'safe' | 'caution' | 'hazard';
  hazard: string;
}

export const REGIONS: RegionDef[] = [
  // Americas — Gulf & Reef Coast
  {
    id: 'am-delta', zone: 'americas', name: 'Silt River Delta', terrain: 'mud', elevation: '0–4 m, sinking',
    observe: ['A school bus lies half-buried in silt, gulls nesting in its windows.', 'Tide lines on the houses sit higher every year.', 'Bottle caps collect in rafts where the river slows.'],
    history: 'Farm runoff and city plastic both reached the sea through this delta.',
    water: 'Brackish, carrying fertiliser and plastic downstream.', wildlife: 'Herons, mudskippers, nesting turtles on the sandbars.',
    resources: 'Reeds, river silt, salvaged pumps.', danger: 'caution', hazard: 'Storm surges flood the low ground during hurricane season.',
  },
  {
    id: 'am-reef', zone: 'americas', name: 'Bleached Reef Shelf', terrain: 'water', elevation: '2–15 m below the surface',
    observe: ['White coral branches, like bones, between patches of stubborn colour.', 'Burst shipping containers spill plastic pellets that drift like fish eggs.', 'A few parrotfish still graze the living corners.'],
    history: 'Warming water and runoff bleached the reef; the cargo spill came later.',
    water: 'Warm and clear on top, cloudy where pellets settle.', wildlife: 'Sea turtles, parrotfish, recovering coral.',
    resources: 'Coral fragments for nurseries, salvage from containers.', danger: 'caution', hazard: 'Rip currents between reef heads.',
  },
  {
    id: 'am-deep', zone: 'americas', name: 'The Whale Road', terrain: 'water', elevation: 'Open gulf',
    observe: ['A rusting oil platform leans into the swell, its flare long dark.', 'Ghost nets drift for kilometres, still catching.', 'At dawn, whale breath hangs in the air if the pod is home.'],
    history: 'A migration corridor between breeding waters here and feeding grounds in the south.',
    water: 'Deep, an oil sheen near the platform.', wildlife: 'Humpback whales (seasonal), flying fish.',
    resources: 'Net rope, platform scrap.', danger: 'hazard', hazard: 'Open water storms; only crossable on calm days.',
  },
  // Asia — Monsoon River Basin
  {
    id: 'as-city', zone: 'asia', name: 'Basin Megacity', terrain: 'urban', elevation: '5–20 m, ringed by hills',
    observe: ['Escalators stopped mid-climb, filled to the handrails with bags.', 'Neon signs still flicker on old solar panels.', 'Bamboo pushes through cracked flyovers.'],
    history: 'Fifteen million people once lived in this bowl; their waste had nowhere to go.',
    water: 'Canals choked with plastic; rainwater collects on rooftops.', wildlife: 'Crows, macaques, river otters returning to cleared canals.',
    resources: 'Recyclable plastic and metal, rooftop solar.', danger: 'caution', hazard: 'Unstable towers; avoid during monsoon winds.',
  },
  {
    id: 'as-landfill', zone: 'asia', name: 'Mount Refuse', terrain: 'rock', elevation: 'Up to 60 m of compacted waste',
    observe: ['Compactor trucks parked in a row, keys still in.', 'Methane vents hiss and shimmer the air.', 'Monsoon gullies have cut fresh canyons through the heap.'],
    history: 'The landfill outgrew its walls a decade before the end.',
    water: 'Leachate pools, black and acidic.', wildlife: 'Kites circling for rats.',
    resources: 'Sortable waste in enormous quantity.', danger: 'hazard', hazard: 'Rubbish slides when monsoon rain soaks the slopes.',
  },
  {
    id: 'as-river', zone: 'asia', name: 'Lantern River Terraces', terrain: 'mud', elevation: 'Terraced hills down to the river',
    observe: ['Upstream, rice terraces still hold water and frogs.', 'Downstream, trash booms snapped and swung open.', 'Paper lanterns from a forgotten festival caught in the reeds.'],
    history: 'The river carries the basin’s waste to the sea, and the sea carries it east.',
    water: 'Clean in the hills, fouled below the city.', wildlife: 'Shorebirds on migration, frogs, otters.',
    resources: 'Rice-terrace seed stock, bamboo.', danger: 'safe', hazard: 'Banks flood in the monsoon.',
  },
  // Africa — Sahel Edge
  {
    id: 'af-village', zone: 'africa', name: 'Well Village', terrain: 'grass', elevation: 'Low plateau, 300 m',
    observe: ['A solar pump stands silent beside a dry trough worn smooth by hooves.', 'Chalk sums still on the school blackboard.', 'Clay jars line the walls, every one empty.'],
    history: 'The village lived by its well; when the pump failed, people walked further each year.',
    water: 'An aquifer below, unreachable until the pump runs.', wildlife: 'Weaver birds, goats gone feral.',
    resources: 'Solar panels, clay, pump parts.', danger: 'safe', hazard: 'Midday heat in the dry season.',
  },
  {
    id: 'af-dunes', zone: 'africa', name: 'Creeping Dunes', terrain: 'sand', elevation: 'Rolling dunes, 300–350 m',
    observe: ['Fence posts poke from the sand — the dunes ate a farm.', 'Bleached ribs of a lorry mark the old road.', 'Where a single acacia survives, everything else gathers in its shade.'],
    history: 'Overgrazing and lost trees let the desert walk south a few metres every year.',
    water: 'None at the surface.', wildlife: 'Fennec foxes, beetles, lizards.',
    resources: 'Glass sand, buried scrap.', danger: 'hazard', hazard: 'Heat exhaustion; sandstorms in the harmattan.',
  },
  {
    id: 'af-oasis', zone: 'africa', name: 'Seasonal Oasis & Savanna', terrain: 'grass', elevation: 'Shallow basin',
    observe: ['A ring of cracked mud shows where the lake was last wet season.', 'Gazelle trails all converge on it, deeper every year.', 'Old irrigation channels lead to fields gone to thorn.'],
    history: 'Fills in the rains, shrinks to a puddle in the dry, but never quite vanishes — yet.',
    water: 'Seasonal lake fed by the rains.', wildlife: 'Gazelle herds, flamingos in a good year.',
    resources: 'Grass seed, reeds.', danger: 'safe', hazard: 'Mud bogs when the lake refills.',
  },
  // Oceania — Rainforest Islands
  {
    id: 'oc-clearcut', zone: 'oceania', name: 'Logged Ridge', terrain: 'mud', elevation: 'Steep ridge, 200–600 m',
    observe: ['A tree harvester rusts where it stopped, jaws still closed on a log.', 'Rain has carved red gullies down the bare slope.', 'Stumps in neat rows, each wider than an Iba is tall.'],
    history: 'The ridge was cut in four years; the soil washed into the sea in two.',
    water: 'Red runoff after every rain.', wildlife: 'Almost none; a few pioneer ferns.',
    resources: 'Logs, machinery scrap.', danger: 'caution', hazard: 'Landslides in the wet season.',
  },
  {
    id: 'oc-canopy', zone: 'oceania', name: 'Remnant Canopy', terrain: 'forest', elevation: 'Valley floor',
    observe: ['Birdsong is loud here — it is the only place left to sing.', 'Strangler figs swallow a ranger’s hut.', 'Fruit falls and nobody eats it; the seed bank of the islands.'],
    history: 'Too steep to log, so it survived; now every displaced animal lives here.',
    water: 'Streams, clean and cold.', wildlife: 'Birds of paradise, tree kangaroos, fruit bats.',
    resources: 'Native seeds, nesting material.', danger: 'safe', hazard: 'Overcrowded wildlife; fragile.',
  },
  {
    id: 'oc-mangrove', zone: 'oceania', name: 'Mangrove Coast', terrain: 'water', elevation: 'Tidal flats',
    observe: ['Half the mangroves are grey stumps, half are glossy green.', 'Shrimp-farm walls cut the tide into squares.', 'Thousands of shorebirds stop here on the flyway — when they can.'],
    history: 'Mangroves were cleared for ponds; the coast eroded without their roots.',
    water: 'Tidal, silty from the ridge runoff.', wildlife: 'Migrating shorebirds, mudcrabs, juvenile fish.',
    resources: 'Mangrove propagules, driftwood.', danger: 'caution', hazard: 'Fast tides cut off the flats.',
  },
  // Antarctica — Peninsula & Ice Shelf
  {
    id: 'an-station', zone: 'antarctica', name: 'Research Station Cove', terrain: 'rock', elevation: 'Rocky point, 20 m',
    observe: ['Logbooks still open on the desk, the last entry about the shelf.', 'Wind turbines turn slowly with nobody to use their power.', 'Weather balloons tangled in the radio mast.'],
    history: 'Scientists here measured the melt until there was no one left to read the numbers.',
    water: 'Meltwater streams in summer.', wildlife: 'Skuas, seals hauling out on the rocks.',
    resources: 'Lab equipment, wind power, records.', danger: 'safe', hazard: 'Katabatic winds off the ice.',
  },
  {
    id: 'an-colony', zone: 'antarctica', name: 'Penguin Rookery', terrain: 'ice', elevation: 'Fast ice and gravel beaches',
    observe: ['Pebble nests in tight rings, every pebble stolen twice.', 'The colony has shifted uphill — the old site is slush.', 'Chicks huddle in crèches while parents fish.'],
    history: 'The colony moves a little further from the sea each year as the ice changes.',
    water: 'Sea, under the fast ice.', wildlife: 'Adélie penguins, leopard seals.',
    resources: 'Guano-fertile gravel, nothing else.', danger: 'caution', hazard: 'Thin ice near the leads.',
  },
  {
    id: 'an-shelf', zone: 'antarctica', name: 'Ice Shelf Edge', terrain: 'ice', elevation: 'Floating shelf, 40 m cliffs',
    observe: ['Blue crevasses open with a sound like thunder.', 'Meltwater lakes sit on top of the shelf in summer, bright as glass.', 'A flagged survey line ends abruptly at a new cliff.'],
    history: 'The shelf holds back the glaciers behind it; if it breaks, the sea rises everywhere.',
    water: 'Melt ponds, the sea below.', wildlife: 'Emperor penguins on the sea ice in winter.',
    resources: 'Pure ice, survey gear.', danger: 'hazard', hazard: 'Unstable during the melt season; ice grips strongly advised.',
  },
  // Europe — Rust Valley
  {
    id: 'eu-works', zone: 'europe', name: 'Rhinemark Chemical Works', terrain: 'urban', elevation: 'Valley floor',
    observe: ['A control room with every alarm light frozen on red.', 'Drums stacked three high, labels sun-bleached to nothing.', 'Moss grows thickest exactly where the pipes don’t leak.'],
    history: 'The plant kept running on automation for months after its staff left.',
    water: 'Cooling ponds tinted green.', wildlife: 'Foxes, pigeons, very little else.',
    resources: 'Machine parts, sealed drums, a working crane.', danger: 'hazard', hazard: 'Leaking valves; vapour on still days.',
  },
  {
    id: 'eu-river', zone: 'europe', name: 'Ochre River', terrain: 'water', elevation: 'Broad valley river',
    observe: ['The water is the colour of rust, and so are the stones.', 'Fishing chairs still on the bank, facing a river without fish.', 'Downstream it runs south, all the way to the warm sea.'],
    history: 'Mine drainage and plant discharge turned it orange; spring floods carry it south.',
    water: 'Acidic, metal-laden.', wildlife: 'Herons, waiting for fish to return.',
    resources: 'River gravel, salvage.', danger: 'caution', hazard: 'Chemical burns if you wade without protection.',
  },
  {
    id: 'eu-hills', zone: 'europe', name: 'Vineyard Hills', terrain: 'grass', elevation: 'Terraced slopes, 150–400 m',
    observe: ['Vines run wild over stone walls, grapes dried on the stem.', 'A farmhouse table set for six, cups still in place.', 'Above the haze line, bees still work the wildflowers.'],
    history: 'High enough to escape the plant’s smoke; the valley’s last clean soil.',
    water: 'Springs and rain cisterns.', wildlife: 'Bees, hares, kestrels.',
    resources: 'Seeds, timber, clean water.', danger: 'safe', hazard: 'Frost in winter.',
  },
];

export const regionsOf = (zone: ZoneId) => REGIONS.filter((r) => r.zone === zone);
export const regionById = (id: string) => REGIONS.find((r) => r.id === id)!;

export interface ZoneClimate {
  setting: string;
  latitude: string;
  temperature: string;
  rainfall: string;
  soil: string;
  vegetation: string;
}

export const CLIMATE: Record<ZoneId, ZoneClimate> = {
  americas: { setting: 'Gulf & Reef Coast', latitude: 'Subtropical north', temperature: '22–31 °C', rainfall: 'Wet summers; hurricanes late in the year', soil: 'River silt, salt-stressed', vegetation: 'Mangrove fringe, sea grass, coastal palms' },
  asia: { setting: 'Monsoon River Basin', latitude: 'Tropical north', temperature: '18–35 °C', rainfall: 'Most of the year’s rain falls in the summer monsoon', soil: 'Fertile alluvium buried under waste', vegetation: 'Rice terraces, bamboo, roadside fig trees' },
  africa: { setting: 'Sahel Edge', latitude: 'Semi-arid tropics', temperature: '25–44 °C', rainfall: 'One short rainy season; long dry season', soil: 'Sandy, crusting, easily blown away', vegetation: 'Acacia, grasses, millet in good years' },
  oceania: { setting: 'Rainforest Islands', latitude: 'Tropical south', temperature: '23–32 °C', rainfall: 'Very wet summers with cyclones; drier winters', soil: 'Thin, nutrient-poor once the forest is gone', vegetation: 'Rainforest, mangroves, fern scrub on cleared land' },
  antarctica: { setting: 'Peninsula & Ice Shelf', latitude: 'Polar south', temperature: '−25 to +3 °C', rainfall: 'Snow; little of it, all year', soil: 'Gravel and ice', vegetation: 'Mosses, lichens, two flowering plants' },
  europe: { setting: 'Rust Valley', latitude: 'Temperate north', temperature: '−3 to 28 °C', rainfall: 'Even through the year; spring snowmelt floods', soil: 'Contaminated in the valley, healthy on the hills', vegetation: 'Beech woods, vineyards, river willows' },
};

// ---------- seasons ----------

export const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_ICON = ['🌱', '☀️', '🍂', '❄️'];

export interface LocalSeason {
  name: string;
  icon: string;
  weather: Weather;
  /** Multiplies how fast this zone's own damage builds environmental pressure. */
  pressure: number;
  /** Multiplies how much pollution this zone sends downstream. */
  outflow: number;
  /** Seed/plant production multiplier for the zone's facility. */
  growth: number;
  terrain?: Partial<Record<Terrain, number>>;
  /** A region that becomes hazardous this season (double movement cost without the right gear). */
  hazardRegion?: string;
  note: string;
}

const S = (name: string, icon: string, weather: Weather, note: string, o: Partial<LocalSeason> = {}): LocalSeason => ({
  name, icon, weather, note, pressure: 1, outflow: 1, growth: 1, ...o,
});

/** Indexed by the global (northern) season. Southern zones run opposite. */
export const LOCAL_SEASONS: Record<ZoneId, LocalSeason[]> = {
  americas: [
    S('Calm dry season', '🌤️', 'clear', 'Settled seas; the best time to work on the reef.'),
    S('Warm build-up', '🌡️', 'heat', 'Sea temperature climbs; coral bleaching stress rises.', { pressure: 1.2 }),
    S('Hurricane season', '🌀', 'storm', 'Warm water fuels storms. Sea routes out of the Americas are rough and the delta floods.', { pressure: 1.5, terrain: { mud: 1.4 }, hazardRegion: 'am-delta' }),
    S('Cool trade winds', '🍃', 'clear', 'Steady winds and clear water.'),
  ],
  asia: [
    S('Pre-monsoon haze', '🌫️', 'fog', 'Hot, still air traps smoke over the basin.', { pressure: 1.1 }),
    S('Monsoon', '🌧️', 'rain', 'Torrential rain floods the river and flushes the city’s waste out to sea.', { outflow: 2, terrain: { mud: 1.3, rock: 1.3 }, hazardRegion: 'as-landfill', growth: 1.3 }),
    S('Retreating rains', '🌦️', 'rain', 'Rivers stay high; debris keeps washing downstream.', { outflow: 1.4 }),
    S('Dry winter smog', '🌫️', 'fog', 'Little rain; burning and stagnant air build pressure.', { pressure: 1.2, outflow: 0.6 }),
  ],
  africa: [
    S('Hot dry season', '🔥', 'heat', 'The hardest months: wells drop and dunes advance.', { pressure: 1.5, terrain: { sand: 1.3 }, hazardRegion: 'af-dunes' }),
    S('The rains', '🌧️', 'rain', 'Short, heavy rains refill the oasis and green the savanna.', { pressure: 0.5, growth: 1.5, terrain: { grass: 1.2 } }),
    S('Harvest dry-down', '🌾', 'clear', 'Grass seeds ripen; water starts to retreat.', { growth: 1.2 }),
    S('Harmattan winds', '💨', 'heat', 'Dry, dusty winds from the desert, carrying dust north.', { pressure: 1.3, outflow: 1.5, terrain: { sand: 1.3 } }),
  ],
  oceania: [
    S('Late wet season', '🌦️', 'rain', 'Rain eases; saplings planted now establish well.', { growth: 1.4 }),
    S('Dry season', '🔥', 'heat', 'Cleared slopes dry out; fire risk where the forest is gone.', { pressure: 1.4 }),
    S('Build-up', '🌡️', 'heat', 'Humidity rises before the rains.', { pressure: 1.1 }),
    S('Wet season & cyclones', '🌀', 'storm', 'Huge growth, but cyclones and landslides on bare ridges.', { growth: 1.6, terrain: { mud: 1.4 }, hazardRegion: 'oc-clearcut' }),
  ],
  antarctica: [
    S('Autumn freeze-up', '🌨️', 'snow', 'Sea ice begins to form; penguins leave for the pack.', { pressure: 0.8 }),
    S('Polar night', '🌌', 'snow', 'Sea ice joins the continent to the ocean routes; travel needs ice grips.', { pressure: 0.6, terrain: { ice: 1.2 } }),
    S('Spring thaw', '🌤️', 'clear', 'Light returns; the colony comes home to nest.', { pressure: 1 }),
    S('Melt season', '💧', 'clear', 'Meltwater lakes weaken the shelf. Its edge is dangerous.', { pressure: 1.6, hazardRegion: 'an-shelf' }),
  ],
  europe: [
    S('Snowmelt floods', '🌊', 'rain', 'Spring floods wash contaminants downstream, south towards Africa.', { outflow: 1.8, hazardRegion: 'eu-river' }),
    S('Low river summer', '☀️', 'heat', 'Low water concentrates the chemicals.', { pressure: 1.3 }),
    S('Autumn fog', '🌫️', 'fog', 'Fog sits in the valley for days.'),
    S('Frost', '❄️', 'snow', 'The overland pass to Asia snows over.', { pressure: 0.8, terrain: { grass: 1.2 } }),
  ],
};

// ---------- routes ----------

export type RouteKind = 'sea' | 'land' | 'mountain' | 'ice';

export const ROUTE_INFO: Record<string, { name: string; kind: RouteKind }> = {
  'americas|europe': { name: 'Atlantic crossing', kind: 'sea' },
  'americas|antarctica': { name: 'Drake Passage', kind: 'sea' },
  'americas|oceania': { name: 'Pacific crossing', kind: 'sea' },
  'asia|europe': { name: 'Silk Road pass', kind: 'mountain' },
  'africa|europe': { name: 'Mediterranean strait', kind: 'sea' },
  'africa|asia': { name: 'Arabian Sea route', kind: 'sea' },
  'asia|oceania': { name: 'Island-hopping chain', kind: 'sea' },
  'africa|antarctica': { name: 'Southern Ocean run', kind: 'sea' },
  'antarctica|oceania': { name: 'Pack-ice bridge', kind: 'ice' },
};

export const ROUTE_BASE: Record<RouteKind, number> = { sea: 18, land: 15, mountain: 22, ice: 20 };

// ---------- planetary flows ----------

export interface Flow {
  from: ZoneId;
  to: ZoneId;
  what: 'plastic' | 'chemicals' | 'dust' | 'heat' | 'meltwater';
  via: string;
  /** Pressure sent per ecology tick when the source is fully damaged. */
  rate: number;
  cause: string;
}

export const FLOWS: Flow[] = [
  { from: 'asia', to: 'americas', what: 'plastic', via: 'North Pacific gyre', rate: 0.35, cause: 'Plastic flushed from Asia’s rivers rode the North Pacific gyre to these shores.' },
  { from: 'asia', to: 'oceania', what: 'plastic', via: 'Island currents', rate: 0.3, cause: 'Waste from the Lantern River drifted down the island currents.' },
  { from: 'europe', to: 'africa', what: 'chemicals', via: 'Mediterranean runoff', rate: 0.35, cause: 'Contaminants from the Ochre River washed south across the Mediterranean.' },
  { from: 'africa', to: 'europe', what: 'dust', via: 'Harmattan winds', rate: 0.12, cause: 'Desert dust blown north by the harmattan settled over the valley.' },
  { from: 'oceania', to: 'antarctica', what: 'heat', via: 'Lost forest carbon', rate: 0.2, cause: 'Carbon from the cleared forests warmed the Southern Ocean under the shelf.' },
  { from: 'europe', to: 'antarctica', what: 'heat', via: 'Industrial emissions', rate: 0.2, cause: 'Emissions from the old industrial valleys keep warming the poles.' },
  { from: 'antarctica', to: 'americas', what: 'meltwater', via: 'Rising seas', rate: 0.22, cause: 'Meltwater from the shelf raised the sea against the delta.' },
  { from: 'antarctica', to: 'asia', what: 'meltwater', via: 'Rising seas', rate: 0.18, cause: 'Rising seas pushed salt water into the basin’s low streets.' },
];

export const FLOW_COLOR: Record<Flow['what'], string> = {
  plastic: '#7fd3ff', chemicals: '#c6e14b', dust: '#f0b46a', heat: '#ff8a5b', meltwater: '#a7e9ff',
};

// ---------- facilities and the economy ----------

/** Completing these base tasks brings a facility online that supplies the global market. */
export const FACILITIES: Record<string, { name: string; material: MaterialId; zone: ZoneId; faction: FactionId }> = {
  'oc-forest': { name: 'Canopy seed nursery', material: 'seeds', zone: 'oceania', faction: 'seedkeepers' },
  'af-pump': { name: 'Village waterworks', material: 'filters', zone: 'africa', faction: 'tidewatchers' },
  'as-landfill': { name: 'Basin sorting plant', material: 'recyclers', zone: 'asia', faction: 'tinkerbots' },
  'eu-plant': { name: 'Tinkerbot workshop', material: 'parts', zone: 'europe', faction: 'tinkerbots' },
  'an-station': { name: 'Station chemistry lab', material: 'neutralisers', zone: 'antarctica', faction: 'tinkerbots' },
  'am-reef': { name: 'Coral & kelp nursery', material: 'habitat', zone: 'americas', faction: 'tidewatchers' },
};

export const MATERIAL_WEIGHT: Record<MaterialId, number> = {
  seeds: 1, filters: 2, recyclers: 3, neutralisers: 2, parts: 3, habitat: 2,
};

// ---------- factions ----------

export interface FactionDef {
  id: FactionId;
  name: string;
  icon: string;
  who: string;
  goal: string;
  territory: ZoneId[];
  resources: string;
  attitude: string;
  depends: string;
  relations: string;
  likes: MaterialId[];
  /** Materials they sell cheaper once standing is high. */
  discount: MaterialId[];
}

export const FACTIONS: FactionDef[] = [
  {
    id: 'seedkeepers', name: 'The Seedkeepers', icon: '🦋', who: 'A colony of pollinator moths that kept the remnant forests alive.',
    goal: 'Reforest everything, as fast as possible.', territory: ['oceania', 'africa'], resources: 'Native seed stocks, pollination.',
    attitude: 'Delighted by planting; suspicious of anything with an engine.', depends: 'Clean water from Africa’s wells to raise seedlings.',
    relations: 'Wary of the Tinkerbots, whose machines once cut the forests. Fond of the Tidewatchers.',
    likes: ['seeds', 'habitat'], discount: ['seeds'],
  },
  {
    id: 'tinkerbots', name: 'The Tinkerbots', icon: '🤖', who: 'Maintenance robots still running decades after their makers left.',
    goal: 'Get infrastructure working again — pumps, plants, power — before anything else.', territory: ['europe', 'asia'],
    resources: 'Repair parts, recycling know-how.', attitude: 'Practical. Restoration is fine, as long as the machines come first.',
    depends: 'The Driftwood Traders to move parts between zones.',
    relations: 'Respect the Traders, puzzled by the Seedkeepers’ distrust.', likes: ['parts', 'recyclers', 'neutralisers'], discount: ['parts', 'recyclers'],
  },
  {
    id: 'tidewatchers', name: 'The Tidewatchers', icon: '🐋', who: 'Whale pods and penguin colonies that remember the old currents.',
    goal: 'Clean water and stable ice, so migrations can continue.', territory: ['americas', 'antarctica'],
    resources: 'Knowledge of currents; guidance for habitat work.', attitude: 'Patient, long-sighted, sad about the reef.',
    depends: 'Restored reefs and quiet seas.', relations: 'Distrust the Tinkerbots’ runoff; allies of the Seedkeepers.',
    likes: ['filters', 'habitat'], discount: ['habitat', 'filters'],
  },
  {
    id: 'driftwood', name: 'Driftwood Traders', icon: '🦦', who: 'An otter caravan that sails salvaged rafts between the zones.',
    goal: 'Keep the routes open and the goods moving.', territory: [], resources: 'Whatever they last picked up.',
    attitude: 'Neutral and cheerful; everyone’s friend if the price is fair.', depends: 'Calm seas. Storms strand them in port.',
    relations: 'Trade with everyone, take no sides.', likes: [], discount: [],
  },
];

// ---------- wildlife ----------

export interface WildlifeDef {
  id: string;
  name: string;
  icon: string;
  /** Where the group wants to be in each global season: [zone, region]. */
  routine: [ZoneId, string][];
  /** The destination must be at least this restored, or the group stays where it is. */
  needs: number;
  why: string;
}

export const WILDLIFE: WildlifeDef[] = [
  {
    id: 'whales', name: 'Humpback pod', icon: '🐋', needs: 0.3,
    routine: [['americas', 'am-deep'], ['antarctica', 'an-shelf'], ['antarctica', 'an-shelf'], ['americas', 'am-deep']],
    why: 'They feed on krill in the southern summer and breed in warm gulf water in the north’s winter and spring.',
  },
  {
    id: 'shorebirds', name: 'Shorebird flock', icon: '🐦', needs: 0.25,
    routine: [['oceania', 'oc-mangrove'], ['asia', 'as-river'], ['asia', 'as-river'], ['oceania', 'oc-mangrove']],
    why: 'They breed in the northern summer and fly south along the flyway to the mangroves.',
  },
  {
    id: 'gazelles', name: 'Gazelle herd', icon: '🦌', needs: 0,
    routine: [['africa', 'af-oasis'], ['africa', 'af-oasis'], ['africa', 'af-village'], ['africa', 'af-village']],
    why: 'They follow water: the oasis in the rains, the village well in the dry months (if it works).',
  },
  {
    id: 'penguins', name: 'Adélie colony', icon: '🐧', needs: 0,
    routine: [['antarctica', 'an-colony'], ['antarctica', 'an-colony'], ['antarctica', 'an-colony'], ['antarctica', 'an-station']],
    why: 'They nest at the rookery, retreating to the rocky cove when the melt turns the old site to slush.',
  },
  {
    id: 'turtles', name: 'Green turtles', icon: '🐢', needs: 0.2,
    routine: [['americas', 'am-reef'], ['americas', 'am-delta'], ['americas', 'am-reef'], ['americas', 'am-reef']],
    why: 'They nest on the delta sandbars in summer and graze sea grass on the reef the rest of the year.',
  },
];

// ---------- gear ----------

export const GEAR: Record<GearId, { name: string; icon: string; price: number; solves: string; terrain?: Partial<Record<Terrain, number>>; routes?: Partial<Record<RouteKind, number>> }> = {
  iceGrips: { name: 'Ice grips', icon: '⛸️', price: 45, solves: 'Halves effort on ice and ice routes; makes the melting shelf safe.', terrain: { ice: 0.5 }, routes: { ice: 0.5 } },
  wadingBoots: { name: 'Wading boots', icon: '🥾', price: 45, solves: 'Halves effort in mud, silt and shallows.', terrain: { mud: 0.5, water: 0.6 } },
  sunHood: { name: 'Sun hood', icon: '👒', price: 35, solves: 'Shade for heat: sand costs much less, dune heat is survivable.', terrain: { sand: 0.6 } },
  climbingKit: { name: 'Climbing kit', icon: '🧗', price: 40, solves: 'Rock and rubble slopes and mountain passes take far less energy.', terrain: { rock: 0.5 }, routes: { mountain: 0.6 } },
  haulHarness: { name: 'Hauling harness', icon: '🎒', price: 50, solves: '+8 carrying capacity, and heavy loads slow you half as much.' },
  floatRaft: { name: 'Float raft', icon: '🛶', price: 55, solves: 'Sea crossings cost less and storms are only half as punishing.', routes: { sea: 0.75 } },
};
