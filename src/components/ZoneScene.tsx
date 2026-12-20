import { useRef, type ReactNode } from 'react';
import type { Player, ZoneId } from '../game/types';
import { ZONES } from '../data/content';
import { WILDLIFE, regionById, type Terrain, type Weather } from '../data/world';
import { Iba } from './Iba';
import { Boulder, Fern, Pebbles, Tree } from './lowpoly';
import { useGame } from '../game/store';

const mix = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `#${[ch(16), ch(8), ch(0)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

const GROUND: Record<Terrain, [string, string]> = {
  urban: ['#6d6873', '#8fa08a'], grass: ['#a8935f', '#6cc35a'], forest: ['#6b5a3a', '#3f9e4f'], sand: ['#c99a5b', '#e3c27a'],
  mud: ['#6b5338', '#7a8f4a'], ice: ['#b9c8d4', '#f2fbff'], rock: ['#6f665c', '#8f9a7a'], water: ['#5a6a5a', '#3fb0d9'],
};

/** Distant silhouettes that say what kind of place this is. */
function Backdrop({ terrain, health }: { terrain: Terrain; health: number }): ReactNode {
  switch (terrain) {
    case 'urban':
      return (
        <g fill={mix('#3f3d4f', '#5b7f86', health)} opacity={0.85}>
          {[20, 60, 95, 150, 190, 240, 280, 330, 365].map((x, i) => (
            <rect key={x} x={x} y={60 - (i % 3) * 18} width={30 + (i % 2) * 10} height={120} rx={2} />
          ))}
          {health > 0.4 && <path d="M0 120 Q60 100 120 118 T240 110 T400 118 V200 H0 Z" fill="#4f9a5a" opacity={0.5} />}
        </g>
      );
    case 'ice':
      return (
        <g>
          <path d="M0 110 L60 60 L110 95 L170 40 L230 90 L290 55 L350 92 L400 70 V200 H0 Z" fill="#dff3ff" stroke="#9cc3dd" strokeWidth={2} />
          <path d="M170 40 L185 70 L160 75 Z M290 55 L300 80 L280 78 Z" fill="#bfe3f5" />
        </g>
      );
    case 'sand':
      return <path d="M0 120 Q80 70 160 112 Q240 80 320 110 Q360 96 400 104 V200 H0 Z" fill={mix('#d9a565', '#e7c58a', health)} />;
    case 'forest':
      return (
        <g fill={mix('#4d5a3a', '#2f7d45', health)}>
          {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={i * 36} cy={88 + (i % 3) * 8} r={30 + (i % 2) * 8} />)}
        </g>
      );
    case 'water':
      return (
        <g>
          <path d="M0 96 H400 V200 H0 Z" fill={mix('#4f6470', '#3aa8dc', health)} />
          <path d="M0 96 Q100 90 200 96 T400 96" stroke="#ffffff" strokeOpacity={0.4} fill="none" />
        </g>
      );
    case 'rock':
      return <path d="M0 120 L50 70 L90 100 L140 50 L200 105 L250 62 L310 100 L360 66 L400 96 V200 H0 Z" fill={mix('#5b5249', '#6f8a64', health)} />;
    case 'mud':
      return <path d="M0 110 Q90 86 180 108 Q260 126 400 100 V200 H0 Z" fill={mix('#4b4f6b', '#6fa08f', health)} />;
    case 'grass':
      return <path d="M0 112 Q100 74 200 104 Q300 80 400 108 V200 H0 Z" fill={mix('#9a8a5a', '#6fbf5a', health)} />;
  }
}

/** One recognisable relic per region: environmental storytelling in the picture itself. */
const LANDMARK: Record<string, (h: number) => ReactNode> = {
  'am-delta': () => (
    <g transform="translate(250 112)">
      <g transform="rotate(-8)">
        <rect x="0" y="0" width="70" height="26" rx="5" fill="#e3b23c" stroke="#5a4320" strokeWidth={2} />
        {[8, 22, 36, 50].map((x) => <rect key={x} x={x} y="5" width="10" height="9" fill="#a8d8ea" />)}
      </g>
      <path d="M-10 26 Q30 18 90 28 L90 40 L-10 40 Z" fill="#6b5338" />
    </g>
  ),
  'am-reef': (h) => (
    <g>
      <rect x="270" y="118" width="46" height="24" fill="#c0563d" stroke="#5a2a1a" strokeWidth={2} transform="rotate(10 290 130)" />
      {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${40 + i * 40} 160 q-6 -20 0 -34 q6 14 0 34`} fill={h > 0.4 ? ['#ff8fa3', '#ffd166', '#c084fc'][i % 3] : '#f4f1ea'} stroke="#8a7a6a" strokeWidth={1} />)}
    </g>
  ),
  'am-deep': () => (
    <g transform="translate(280 40)" stroke="#3b3b45" strokeWidth={2}>
      <rect x="0" y="40" width="60" height="10" fill="#7d8a95" />
      <path d="M8 50 L0 110 M52 50 L60 110 M30 50 L30 110" fill="none" />
      <path d="M40 40 L46 0 L52 40" fill="#9aa3ad" />
    </g>
  ),
  'as-city': () => (
    <g transform="translate(60 92)">
      <rect x="0" y="0" width="90" height="50" fill="#8a7f95" stroke="#3a3842" strokeWidth={2} />
      <rect x="8" y="6" width="74" height="10" fill="#ff7ab6" opacity={0.7} className="neon" />
      <path d="M10 50 L40 22 L46 22 L16 50 Z" fill="#c9c2a8" />
    </g>
  ),
  'as-landfill': () => (
    <g>
      <path d="M120 150 Q200 70 300 150 Z" fill="#7a6a55" />
      {[150, 190, 230].map((x, i) => <rect key={x} x={x} y={120 - i * 4} width="12" height="10" fill={['#9fd6e8', '#e07a5f', '#c9c2a8'][i]} />)}
      <rect x="300" y="128" width="44" height="22" rx="4" fill="#4f8f5a" stroke="#2a3a2a" strokeWidth={2} />
    </g>
  ),
  'as-river': (h) => (
    <g>
      {[0, 1, 2].map((i) => <path key={i} d={`M${230 + i * 20} ${110 - i * 14} h120`} stroke={mix('#7a8f4a', '#5fbf5a', h)} strokeWidth={10} />)}
      <circle cx="90" cy="150" r="7" fill="#ffcf6b" stroke="#a25b2a" strokeWidth={1.5} />
    </g>
  ),
  'af-village': (h) => (
    <g transform="translate(90 96)">
      <rect x="0" y="0" width="10" height="46" fill="#7d8a95" stroke="#3d4650" strokeWidth={2} />
      <rect x="-14" y="-10" width="38" height="12" fill="#2f4f8f" stroke="#1d2433" strokeWidth={2} />
      <rect x="20" y="36" width="40" height="10" rx="3" fill={h > 0.4 ? '#5fb7d9' : '#b8956a'} stroke="#5a4320" strokeWidth={2} />
      <path d="M120 46 L120 10 L160 0 L200 10 L200 46 Z" fill="#d8b27a" stroke="#6b4228" strokeWidth={2} />
    </g>
  ),
  'af-dunes': () => (
    <g transform="translate(240 118)" fill="none" stroke="#efe4cf" strokeWidth={3}>
      <path d="M0 20 Q10 0 20 20 M24 20 Q34 0 44 20 M48 20 Q58 0 68 20" />
      <path d="M-20 22 L90 22" stroke="#a27a4f" />
    </g>
  ),
  'af-oasis': (h) => (
    <g>
      <ellipse cx="220" cy="148" rx={40 + h * 60} ry={8 + h * 8} fill={h > 0.3 ? '#5fb7d9' : '#b8956a'} stroke="#8a6a4a" strokeDasharray="4 3" />
      <path d="M90 140 l4 -30 m-4 30 l-12 -24 m12 24 l14 -22" stroke="#6b8f3a" strokeWidth={3} />
    </g>
  ),
  'oc-clearcut': () => (
    <g transform="translate(260 104)">
      <rect x="0" y="12" width="56" height="26" rx="4" fill="#d9a63a" stroke="#5a4320" strokeWidth={2} />
      <path d="M56 18 L84 6 L92 14" stroke="#5a4320" strokeWidth={5} fill="none" />
      <circle cx="12" cy="40" r="7" fill="#333" /><circle cx="44" cy="40" r="7" fill="#333" />
    </g>
  ),
  'oc-canopy': () => (
    <g transform="translate(270 96)">
      <rect x="0" y="10" width="44" height="34" fill="#8a6a45" stroke="#4a3020" strokeWidth={2} />
      <path d="M-6 12 L22 -6 L50 12 Z" fill="#6b4a30" />
      <path d="M0 0 Q20 30 6 44 M40 4 Q30 30 44 44" stroke="#3f7d3a" strokeWidth={4} fill="none" />
    </g>
  ),
  'oc-mangrove': (h) => (
    <g>
      {[60, 120, 300, 350].map((x, i) => (
        <g key={x} transform={`translate(${x} 130)`}>
          <path d="M0 10 L-8 26 M0 10 L8 26 M0 10 L0 26" stroke="#6b4a30" strokeWidth={2} />
          <circle cx="0" cy="0" r="14" fill={i / 4 < h ? '#3f9e55' : '#8a8a7a'} />
        </g>
      ))}
    </g>
  ),
  'an-station': () => (
    <g transform="translate(250 86)">
      <rect x="0" y="20" width="70" height="36" fill="#e85d3f" stroke="#5a1f14" strokeWidth={2} />
      <rect x="10" y="28" width="14" height="10" fill="#bfe3f5" />
      <path d="M96 6 L96 56" stroke="#ccc" strokeWidth={3} />
      <g className="turbine">
        <path d="M96 6 L96 -22 M96 6 L120 18 M96 6 L72 18" stroke="#eee" strokeWidth={3} />
      </g>
    </g>
  ),
  'an-colony': () => (
    <g>{[0, 1, 2, 3, 4].map((i) => <ellipse key={i} cx={240 + i * 22} cy={150} rx={9} ry={3} fill="#8a8f95" />)}</g>
  ),
  'an-shelf': (h) => (
    <g>
      <path d="M200 120 L230 160 M260 116 L250 160" stroke="#5fa8d9" strokeWidth={3} />
      {h < 0.6 && <ellipse cx="320" cy="128" rx="34" ry="6" fill="#7fd3ff" opacity={0.8} />}
    </g>
  ),
  'eu-works': (h) => (
    <g transform="translate(240 70)">
      <rect x="0" y="30" width="110" height="60" fill={mix('#5a5560', '#8a8fa0', h)} stroke="#2d2a33" strokeWidth={2} />
      <rect x="20" y="-10" width="14" height="40" fill="#4a4550" />
      <rect x="70" y="0" width="12" height="30" fill="#4a4550" />
      <g opacity={1 - h} className="smoke"><circle cx="27" cy="-18" r="10" fill="#9aab4a" /><circle cx="36" cy="-32" r="13" fill="#9aab4a" /></g>
      {[0, 1, 2].map((i) => <rect key={i} x={-40 + i * 14} y={70} width={12} height={20} rx={3} fill="#c0563d" stroke="#5a2a1a" />)}
    </g>
  ),
  'eu-river': () => (
    <g transform="translate(80 128)">
      <path d="M0 0 L0 -18 L14 -18 L14 0 M0 -10 L14 -10" stroke="#e5e0d8" strokeWidth={2.5} fill="none" />
    </g>
  ),
  'eu-hills': (h) => (
    <g>
      {[0, 1, 2, 3].map((i) => <path key={i} d={`M${60 + i * 80} 130 q20 -14 40 0`} stroke={mix('#7a6a4a', '#5aa84a', h)} strokeWidth={6} fill="none" />)}
      <rect x="300" y="96" width="52" height="30" fill="#efe4cf" stroke="#6b4228" strokeWidth={2} />
      <path d="M294 98 L326 78 L358 98 Z" fill="#c0563d" />
    </g>
  ),
};

interface SceneProps {
  zone: ZoneId;
  region: string;
  health: number;
  players: Player[];
  weather: Weather;
  incident?: boolean;
  wildlife: string[];
  /** Mini-games won and tasks completed in this region: each one grows a tree in the scene. */
  grown?: number;
}

/**
 * Plants that pop up in a painted scene, one per finished mini-game or task (not in Antarctica).
 * Each region picks species that suit it; slots are spread over the ground, nearer ones lower and bigger.
 * The Americas coast grows algae in its shallows instead of trees.
 */
const GROWN_TREES: Partial<Record<ZoneId, string[]>> = {
  americas: ['algae-3', 'algae-2', 'algae-4', 'algae-1', 'algae-3', 'algae-2'],
  africa: ['acacia', 'palm', 'dome', 'acacia', 'palm', 'dome'],
  asia: ['bonsai', 'maple', 'cypress', 'dome', 'pine', 'bonsai'],
  europe: ['oak', 'pine', 'cypress', 'dome', 'maple', 'pine'],
  oceania: ['palm', 'acacia', 'maple', 'dome', 'palm', 'oak'],
};
const plantSrc = (name: string) => (name.startsWith('algae') ? `/games/americas/algae/${name}.webp` : `/trees/${name}.webp`);
/** left (% across), bottom (% up), height (% of the scene's height). */
const TREE_SLOTS: [number, number, number][] = [
  [36, 3, 55], [60, 13, 38], [87, 2, 60], [48, 17, 31], [73, 8, 46], [24, 15, 36],
];
/** Algae stay low, along the waterline and the rocks. */
const ALGAE_SLOTS: [number, number, number][] = [
  [33, 4, 30], [61, 15, 20], [86, 3, 36], [47, 19, 15], [72, 7, 26], [18, 11, 23],
];

/** Regions with a painted backdrop: it replaces the drawn landscape; the Ibas, weather and wildlife stay on top. */
/**
 * `focus` is which part of the painting stays in view when the banner trims it (CSS background-position).
 * `restored` is the healed version: once the region is saved, the scene cross-fades to it (framed by `restoredFocus`, if its shape differs).
 */
const SCENE_ART: Partial<Record<ZoneId, { src: string; focus?: string; restored?: string; restoredFocus?: string }>> = {
  americas: { src: '/games/americas/scene.webp', restored: '/games/americas/scene-restored.webp' },
  asia: { src: '/games/asia/scene.webp', restored: '/games/asia/scene-restored.webp', restoredFocus: 'center 60%' },
  // Keep the cracked ice shelf in the foreground: trim from the sky, not the ground.
  antarctica: { src: '/games/antarctica/scene.webp', focus: 'center bottom', restored: '/games/antarctica/scene-restored.webp' },
  africa: { src: '/games/africa/scene.webp', focus: 'center 70%', restored: '/games/africa/scene-restored.webp' },
  oceania: { src: '/games/oceania/scene.webp', focus: 'center 65%', restored: '/games/oceania/scene-restored.webp', restoredFocus: 'center 55%' },
  europe: { src: '/games/europe/scene.webp', focus: 'center 60%', restored: '/games/europe/scene-restored.webp', restoredFocus: 'center 68%' },
};

/** Illustrated, layered view of the region you're standing in. Everything is keyed to restoration. */
export function ZoneScene({ zone, region, health, players, weather, incident = false, wildlife, grown = 0 }: SceneProps) {
  // Trees already grown when you arrive just stand there; only ones grown while you watch pop up.
  const arrived = useRef({ zone, n: grown });
  if (arrived.current.zone !== zone) arrived.current = { zone, n: grown };
  const trees = (GROWN_TREES[zone] ?? []).slice(0, grown);
  const meId = useGame().state.me;
  const pal = ZONES[zone].palette;
  const r = regionById(region);
  const [g0, g1] = GROUND[r.terrain];
  const plants = r.terrain === 'ice' ? 0 : Math.round(health * 6);
  const litter = Math.round((1 - health) * 7);
  const dark = weather === 'storm' ? 0.35 : weather === 'rain' || weather === 'fog' ? 0.15 : 0;
  const ground = mix(g0, g1, health);
  const art = SCENE_ART[zone];
  return (
    <div className={`scene paint scene--${weather}`}>
      {art ? (
        // Covers the banner whatever the painting's shape, trimmed once, keeping its focus in view.
        <>
          <div className="scene__art" style={{ backgroundImage: `url(${art.src})`, backgroundPosition: art.focus ?? 'center' }} aria-hidden />
          {art.restored && (
            <div className={`scene__art scene__art--restored ${health >= 1 ? 'is-on' : ''}`} style={{ backgroundImage: `url(${art.restored})`, backgroundPosition: art.restoredFocus ?? art.focus ?? 'center' }} aria-hidden />
          )}
          {/* Farthest (highest) first, so nearer trees overlap them; rain and the Ibas stay on top. */}
          {trees.map((name, i) => { const slots = name.startsWith('algae') ? ALGAE_SLOTS : TREE_SLOTS; return { name, i, slot: slots[i % slots.length] }; })
            .sort((a, b) => b.slot[1] - a.slot[1])
            .map(({ name, i, slot: [left, bottom, h] }) => (
              <img key={i} src={plantSrc(name)} alt="" aria-hidden draggable={false}
                className={`scene__tree ${name.startsWith('algae') ? 'scene__tree--algae' : ''} ${i >= arrived.current.n ? 'scene__tree--new' : ''}`}
                style={{ left: `${left}%`, bottom: `${bottom}%`, height: `${h}%`, animationDelay: name.startsWith('algae') ? (i >= arrived.current.n ? `0s, ${-i * 0.7}s` : `${-i * 0.7}s`) : undefined }} />
            ))}
        </>
      ) : (
      <svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" className="scene__svg" aria-hidden>
        <defs>
          <linearGradient id={`sky-${region}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={mix(mix('#8a8a9a', pal.sky, 0.25 + health * 0.75), '#2a2a44', dark)} />
            <stop offset="1" stopColor={mix('#fff6e0', '#55557a', dark)} />
          </linearGradient>
          <linearGradient id={`gnd-${region}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={ground} />
            <stop offset="1" stopColor={mix(ground, '#000000', 0.25)} />
          </linearGradient>
        </defs>
        <rect width="400" height="200" fill={`url(#sky-${region})`} />
        {weather !== 'storm' && <circle cx="330" cy="38" r="18" fill={weather === 'heat' ? '#ffcf5c' : '#fff6c8'} opacity={0.85} className="scene__sun" />}
        <g className="scene__far"><Backdrop terrain={r.terrain} health={health} /></g>
        <path d="M0 140 Q100 124 200 138 T400 132 V200 H0 Z" fill={`url(#gnd-${region})`} />
        {r.terrain !== 'water' && r.terrain !== 'ice' && (
          <path d="M0 168 Q120 154 240 170 T400 162 V200 H0 Z" fill={mix(pal.dirty, pal.water, health)} opacity={0.75} />
        )}
        <g className="scene__landmark">{LANDMARK[region]?.(health)}</g>
        {Array.from({ length: plants }, (_, i) => (
          <g key={i} transform={`translate(${30 + i * 62} ${150 - (i % 2) * 6})`}>
            <g className="grow"><Tree x={0} y={0} s={0.9 + (i % 3) * 0.15} c={pal.leaf} /></g>
          </g>
        ))}
        {Array.from({ length: litter }, (_, i) => (
          <rect key={i} x={24 + i * 52} y={164 + (i % 2) * 12} width={7} height={5} rx={1.5}
            fill={['#9fd6e8', '#e07a5f', '#c9c2a8'][i % 3]} transform={`rotate(${(i * 37) % 60 - 30} ${27 + i * 52} ${166 + (i % 2) * 12})`} />
        ))}
        {incident && <path d="M0 176 Q70 164 140 180 Q90 194 0 190 Z" fill="#26222e" opacity={0.6} className="scene__spill" />}
        {/* foreground framing: boulders and ferns, like a painted diorama edge */}
        <g>
          <Boulder x={26} y={190} s={1.4} c={r.terrain === 'ice' ? '#dfeef6' : '#8f8a84'} />
          <Boulder x={378} y={191} s={1.2} c={r.terrain === 'ice' ? '#dfeef6' : '#8f8a84'} />
          {r.terrain !== 'ice' && r.terrain !== 'sand' && <><Fern x={56} y={192} s={1} c={mix('#8a9a3a', '#5f9a2e', health)} /><Fern x={350} y={193} s={0.9} c={mix('#8a9a3a', '#5f9a2e', health)} /></>}
          <Pebbles x={200} y={190} n={7} spread={70} seed={region.length} />
        </g>
      </svg>
      )}
      {weather !== 'clear' && <div className={`weather weather--${weather}`} aria-hidden />}
      <div className="scene__actors">
        {wildlife.map((id, i) => {
          const w = WILDLIFE.find((x) => x.id === id)!;
          return <span key={id} className="scene__wild" style={{ left: `${72 - i * 10}%` }} title={w.name}>{w.icon}</span>;
        })}
        {players.map((pl, i) => (
          <div key={pl.id} className="scene__iba" style={{ left: `${10 + i * 12}%` }}>
            <Iba id={pl.iba} size={86} mood={pl.downedAt ? 'downed' : health >= 1 ? 'celebrate' : health < 0.2 ? 'worried' : 'idle'} flip={i % 2 === 1} />
            {/* You, a friend playing online (just their name), or a simulated Iba (🤖). */}
            <span className={`nameplate ${pl.id === meId ? 'nameplate--you' : ''}`}>{pl.id === meId ? 'You' : `${pl.id[0].toUpperCase()}${pl.id.slice(1)}${pl.isBot ? ' 🤖' : ''}`}</span>
            {pl.restingUntil && <span className="zzz">z z z</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
