// Generated from the supplied Australia art (backgrounds removed). Ratios are width / height.

export const OCEANIA_ART = '/games/oceania';

/** Natural nest materials. Light ones drift and sway as they fall; heavy ones drop straight. */
export const NEST_MATERIALS: { src: string; r: number; light: boolean }[] = [
  {"src": "stick-0", "r": 0.441, "light": false},
  {"src": "stick-1", "r": 0.365, "light": false},
  {"src": "stick-2", "r": 0.335, "light": false},
  {"src": "stick-3", "r": 0.506, "light": false},
  {"src": "stick-4", "r": 0.635, "light": false},
  {"src": "stick-5", "r": 0.576, "light": false},
  {"src": "stick-6", "r": 0.635, "light": false},
  {"src": "stick-7", "r": 1.667, "light": false},
  {"src": "stick-8", "r": 0.647, "light": false},
  {"src": "stick-9", "r": 0.365, "light": false},
  {"src": "a-straw", "r": 1.735, "light": false},
  {"src": "a-bundle", "r": 2.267, "light": false},
  {"src": "a-leaves", "r": 1.393, "light": true},
  {"src": "a-feather", "r": 1.213, "light": true},
  {"src": "a-moss", "r": 1.717, "light": false},
  {"src": "a-bark", "r": 1.717, "light": false},
  {"src": "a-cotton", "r": 1.429, "light": true},
  {"src": "a-grass", "r": 1.133, "light": false},
  {"src": "a-flowers", "r": 1.029, "light": true},
  {"src": "a-vine", "r": 0.806, "light": false},
  {"src": "b-stick-0", "r": 0.919, "light": false},
  {"src": "b-stick-1", "r": 1.244, "light": false},
  {"src": "b-stick-2", "r": 1.063, "light": false},
  {"src": "b-stick-3", "r": 1.453, "light": false},
  {"src": "b-stick-4", "r": 1.318, "light": false},
  {"src": "b-stick-5", "r": 0.914, "light": false},
  {"src": "b-stick-6", "r": 1.149, "light": false},
  {"src": "b-stick-7", "r": 1.104, "light": false},
  {"src": "b-stick-8", "r": 1.56, "light": false},
  {"src": "b-leaf-9", "r": 0.827, "light": true},
  {"src": "b-leaf-10", "r": 1.214, "light": true},
  {"src": "b-leaf-11", "r": 0.938, "light": true},
  {"src": "b-leaf-12", "r": 0.632, "light": true},
  {"src": "b-leaf-13", "r": 1.033, "light": true},
  {"src": "b-leaf-14", "r": 0.863, "light": true},
  {"src": "b-leaf-15", "r": 0.876, "light": true},
  {"src": "b-leaf-16", "r": 1.111, "light": true},
  {"src": "b-straw-17", "r": 1.735, "light": false},
  {"src": "b-straw-18", "r": 0.941, "light": false},
  {"src": "b-feather-19", "r": 1.25, "light": true},
  {"src": "b-feather-20", "r": 1.417, "light": true},
  {"src": "b-moss", "r": 1.65, "light": false},
  {"src": "b-cotton", "r": 1.111, "light": true},
  {"src": "b-vine", "r": 1.278, "light": false},
  {"src": "b-flower-27", "r": 1.111, "light": true},
  {"src": "b-flower-28", "r": 1.028, "light": true},
  {"src": "b-flower-29", "r": 0.958, "light": true},
  {"src": "b-bark", "r": 1.478, "light": false},
];

export const NEST_ART = { src: `${OCEANIA_ART}/nest.webp`, r: 1.466 };

/** Memory-card faces (each appears twice) and the shared card back. */
export const CARD_FACES = ['oak', 'pine', 'blossom', 'palm', 'bush', 'grass', 'mushroom', 'rocks'] as const;
export const cardSrc = (face: string) => `${OCEANIA_ART}/card-${face}.webp`;

export const oceaniaSrc = (name: string) => `${OCEANIA_ART}/${name}.webp`;
