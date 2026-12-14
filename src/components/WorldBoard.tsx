import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPE, type WheelEvent as RWE } from 'react';
import type { GameState, ZoneId } from '../game/types';
import { ZONES, ZONE_IDS } from '../data/content';
import { FLOWS, FLOW_COLOR, REGIONS, WILDLIFE, type Weather } from '../data/world';
import { zoneProgress } from '../game/helpers';
import { facilityOnline, localSeason, routeStormy } from '../game/world';
import {
  Acacia, Bones, Box, Boat, Cloud, Elephant, Excavator, Gazelle, Iceberg, LogTruck, Pagoda, Penguin, Pine, Rock, Seal, Slab, Smoke,
  Stump, Trash, Tree, Turbine, WaterTower, Whale, mix, pts, type Pt,
} from './lowpoly';

const W = 1600, H = 900;

interface IslandDef {
  outline: Pt[];
  depth: number;
  /** Damaged → restored colours of the top surface. */
  top: [string, string];
  cliff: string;
  /** Where the zone's pin and the rafts dock (in the water, at the island's front). */
  dock: Pt;
  /** Above the island, for weather. */
  sky: Pt;
}

const ISLANDS: Record<ZoneId, IslandDef> = {
  americas: {
    outline: [[150, 170], [230, 118], [360, 106], [470, 136], [560, 150], [584, 214], [522, 262], [442, 252], [402, 300], [330, 322], [250, 292], [168, 262]],
    depth: 46, top: ['#a7a271', '#79c457'], cliff: '#9a6a43', dock: [230, 352], sky: [360, 70],
  },
  europe: {
    outline: [[650, 150], [740, 96], [862, 84], [962, 110], [1012, 170], [982, 250], [902, 290], [820, 300], [758, 262], [690, 240]],
    depth: 44, top: ['#b9a466', '#84c95a'], cliff: '#9a6a43', dock: [720, 318], sky: [840, 50],
  },
  asia: {
    outline: [[1060, 150], [1160, 100], [1300, 88], [1422, 120], [1492, 180], [1472, 270], [1382, 320], [1262, 332], [1140, 300], [1070, 240]],
    depth: 50, top: ['#a99a72', '#74c060'], cliff: '#8f6240', dock: [1132, 352], sky: [1280, 52],
  },
  africa: {
    outline: [[170, 480], [262, 430], [382, 420], [482, 452], [562, 522], [560, 612], [502, 690], [420, 742], [340, 722], [280, 652], [200, 602]],
    depth: 48, top: ['#d9a54a', '#a9cf5a'], cliff: '#b0703f', dock: [228, 742], sky: [380, 388],
  },
  oceania: {
    outline: [[690, 540], [792, 480], [922, 470], [1042, 520], [1082, 600], [1032, 690], [922, 742], [810, 722], [730, 662]],
    depth: 46, top: ['#b7794a', '#4fae4f'], cliff: '#9a5a3a', dock: [752, 752], sky: [880, 430],
  },
  antarctica: {
    outline: [[1160, 560], [1240, 500], [1362, 480], [1482, 520], [1532, 600], [1502, 690], [1392, 742], [1262, 732], [1182, 672]],
    depth: 40, top: ['#cfe3ee', '#f4fbff'], cliff: '#8fc6e2', dock: [1200, 770], sky: [1350, 440],
  },
};

/** Where each region sits on the board (some are offshore: reefs and open water). */
const REGION_POS: Record<string, Pt> = {
  'am-delta': [300, 236], 'am-reef': [548, 318], 'am-deep': [650, 392],
  'as-city': [1176, 170], 'as-landfill': [1350, 214], 'as-river': [1226, 290],
  'af-village': [322, 514], 'af-dunes': [492, 572], 'af-oasis': [360, 650],
  'oc-clearcut': [960, 566], 'oc-canopy': [796, 596], 'oc-mangrove': [966, 700],
  'an-station': [1240, 606], 'an-colony': [1384, 556], 'an-shelf': [1456, 668],
  'eu-works': [748, 170], 'eu-river': [872, 236], 'eu-hills': [936, 140],
};

const inside = (pt: Pt, poly: Pt[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

/** Ground cover scattered across an island top: it greens (or freezes) as the zone heals. */
function Ground({ z, outline, p }: { z: ZoneId; outline: Pt[]; p: number }) {
  const xs = outline.map((q) => q[0]), ys = outline.map((q) => q[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const spots: Pt[] = [];
  for (let i = 0; spots.length < 34 && i < 400; i++) {
    const q: Pt = [x0 + ((i * 97 + z.length * 31) % 1000) / 1000 * (x1 - x0), y0 + ((i * 61 + z.length * 17) % 1000) / 1000 * (y1 - y0)];
    // keep a margin from the edge so detail never hangs off a cliff
    const cx = xs.reduce((a, b) => a + b, 0) / xs.length, cy = ys.reduce((a, b) => a + b, 0) / ys.length;
    if (inside([cx + (q[0] - cx) * 1.15, cy + (q[1] - cy) * 1.15], outline)) spots.push(q);
  }
  const ice = z === 'antarctica';
  return (
    <g opacity={0.9}>
      {spots.map(([x, y], i) => {
        const k = i % 5;
        if (ice) return k < 2 ? <polygon key={i} points={pts([[x - 6, y], [x - 2, y - 5], [x + 5, y - 3], [x + 7, y]])} fill="#dcecf5" /> : null;
        if (k === 0) return <polygon key={i} points={pts([[x - 5, y], [x - 2, y - 5], [x + 4, y - 4], [x + 6, y]])} fill={mix('#8a7a62', '#9aa090', p)} />;
        if (k === 1 || k === 2) {
          const g = mix('#a08a52', k === 1 ? '#5cb84a' : '#4aa040', p);
          return (
            <g key={i}>
              <polygon points={pts([[x - 6, y], [x, y - 6], [x, y]])} fill={mix(g, '#ffffff', 0.12)} />
              <polygon points={pts([[x, y - 6], [x + 6, y], [x, y]])} fill={mix(g, '#000000', 0.15)} />
            </g>
          );
        }
        if (k === 3 && p > 0.5) return <circle key={i} cx={x} cy={y - 1} r={1.8} fill={['#ffd36b', '#ff9fb0', '#ffffff'][i % 3]} />;
        return <path key={i} d={`M${x - 3} ${y} l1 -4 M${x} ${y} l0 -5 M${x + 3} ${y} l-1 -4`} stroke={mix('#9a8a52', '#3f9a3a', p)} strokeWidth={1.2} />;
      })}
    </g>
  );
}

/** Trees that regrow as a zone heals: the first ones survive even at 0%. */
function Grove({ spots, p, kind = 'tree', c }: { spots: Pt[]; p: number; kind?: 'tree' | 'pine' | 'acacia'; c?: string }) {
  const alive = Math.max(2, Math.round(spots.length * (0.25 + p * 0.75)));
  return (
    <>
      {spots.map(([x, y], i) =>
        i >= alive ? <Tree key={i} x={x} y={y} s={0.8} dead /> :
          kind === 'pine' ? <Pine key={i} x={x} y={y} s={0.9} c={c} /> :
            kind === 'acacia' ? <Acacia key={i} x={x} y={y} s={0.9} c={c} /> :
              <Tree key={i} x={x} y={y} s={0.95} c={c} />,
      )}
    </>
  );
}

function River({ d, p, dirty, clean = '#4fb3e6', w = 10 }: { d: string; p: number; dirty: string; clean?: string; w?: number }) {
  return (
    <>
      <path d={d} stroke={mix(dirty, clean, p)} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} stroke="#ffffff" strokeOpacity={0.25 * p} strokeWidth={2} fill="none" strokeDasharray="6 14" className="lp-flow" />
    </>
  );
}

const Cracks = ({ x, y, o }: { x: number; y: number; o: number }) =>
  o <= 0.02 ? null : (
    <path d={`M${x} ${y} l14 6 l10 -8 m-10 8 l4 12 l14 2 m-28 -14 l-12 10 l-6 -6`} stroke="#7a4f2c" strokeWidth={1.6} fill="none" opacity={o} />
  );

/** Each continent's story, drawn so restoration visibly changes it. */
function Features({ z, p, s }: { z: ZoneId; p: number; s: GameState }) {
  const wild = (id: string) => s.world.wildlife[id];
  switch (z) {
    case 'americas':
      return (
        <g>
          <River d="M372 132 Q420 176 470 170 Q530 168 572 204" p={p} dirty="#7c7a4a" />
          <Box x={214} y={196} w={22} h={26} c="#a3523a" />
          <Box x={238} y={192} w={14} h={44} d={7} c="#8a3f2c" />
          <Smoke x={246} y={144} o={1 - p} />
          <Box x={272} y={190} w={18} h={34} c="#9aa3ad" />
          <Box x={294} y={196} w={16} h={24} c="#b4bcc4" />
          <Box x={318} y={186} w={20} h={40} c="#8f98a3" />
          <Grove spots={[[180, 236], [208, 262], [248, 266], [352, 270], [392, 236], [432, 214], [480, 228], [520, 220], [404, 150], [452, 128]]} p={p} />
          {/* outflow pipe at the coast */}
          <rect x={548} y={226} width={16} height={12} rx={3} fill="#7d8a95" stroke="#3d4650" />
          {p < 0.7 && <path d="M564 232 q10 10 8 30" stroke="#6b5a3a" strokeWidth={6} fill="none" opacity={1 - p} />}
          <Trash x={610} y={278} n={Math.round((1 - p) * 16)} spread={46} seed={2} />
          <Boat x={640} y={300} />
          {/* reef and oil platform offshore */}
          {[0, 1, 2, 3, 4].map((i) => (
            <polygon key={i} points={pts([[528 + i * 10, 334], [532 + i * 10, 322], [536 + i * 10, 334]])} fill={p > 0.4 ? ['#ff8fa3', '#ffd166', '#c084fc'][i % 3] : '#f1ece0'} />
          ))}
          <g transform="translate(676 360)">
            <rect x={0} y={10} width={34} height={6} fill="#7d8a95" />
            <path d="M4 16 L0 34 M30 16 L34 34 M17 16 L17 34" stroke="#4f5964" strokeWidth={2} />
            <path d="M24 10 L27 -10 L30 10" fill="#9aa3ad" />
          </g>
          {p < 0.5 && <ellipse cx={694} cy={404} rx={44} ry={9} fill="#2b2a33" opacity={0.35 * (1 - p)} />}
          {wild('whales')?.zone === 'americas' && <Whale x={630} y={440} />}
        </g>
      );
    case 'europe':
      return (
        <g>
          <River d="M910 104 Q880 150 896 196 Q904 240 862 282 Q840 300 826 306" p={p} dirty="#c8743a" />
          <Box x={700} y={196} w={36} h={26} c="#9a4a32" />
          <Box x={740} y={190} w={26} h={20} c="#a8563a" />
          <Box x={716} y={170} w={8} h={36} d={5} c="#6b3a2a" />
          <Box x={752} y={170} w={8} h={30} d={5} c="#6b3a2a" />
          <Smoke x={720} y={128} o={1 - p} />
          <Smoke x={756} y={134} o={(1 - p) * 0.8} />
          <ellipse cx={782} cy={228} rx={22} ry={8} fill={mix('#9ab83a', '#4fb3e6', p)} />
          {p < 0.7 && [0, 1, 2].map((i) => <rect key={i} x={690 + i * 10} y={222} width={8} height={11} rx={2} fill="#c0563d" stroke="#5a2a1a" strokeWidth={0.8} />)}
          <Box x={846} y={168} w={30} h={18} c="#e9d6a8" roof="#a8423a" />
          {[0, 1, 2, 3].map((i) => <path key={i} d={`M${922 + i * 12} 118 l-14 22`} stroke={mix('#8a7a4a', '#5aa84a', p)} strokeWidth={4} strokeLinecap="round" />)}
          <Grove spots={[[676, 168], [800, 108], [830, 128], [960, 168], [930, 246], [890, 270], [804, 266], [980, 214]]} p={p} kind="pine" />
          {p > 0.45 && <><Turbine x={958} y={236} /><Turbine x={990} y={206} /></>}
          <Cracks x={812} y={196} o={(1 - p) * 0.8} />
        </g>
      );
    case 'asia':
      return (
        <g>
          {[[1104, 186, 20, 52], [1128, 196, 18, 70], [1150, 182, 22, 46], [1176, 196, 16, 60], [1198, 186, 20, 38]].map(([x, y, w, h], i) => (
            <Box key={i} x={x} y={y} w={w} h={h} d={8} c={mix('#7d7a85', '#8fa8b5', p)} />
          ))}
          <Pagoda x={1240} y={170} />
          {/* the landfill shrinks as it is processed */}
          <g transform={`translate(1356 236) scale(${0.45 + (1 - p) * 0.55}) translate(-1356 -236)`}>
            <polygon points={pts([[1280, 240], [1316, 186], [1360, 160], [1404, 182], [1440, 240]])} fill="#8a7a62" />
            <polygon points={pts([[1360, 160], [1404, 182], [1440, 240], [1376, 240]])} fill="#6f6250" />
            <Trash x={1356} y={208} n={26} spread={36} seed={5} />
          </g>
          {p < 0.85 && <Excavator x={1300} y={268} />}
          <River d="M1300 300 Q1240 290 1200 314 Q1160 332 1120 334" p={p} dirty="#7a8f4a" />
          <Trash x={1180} y={320} n={Math.round((1 - p) * 8)} spread={20} seed={7} />
          <Trash x={1096} y={372} n={Math.round((1 - p) * 14)} spread={40} seed={9} />
          <Grove spots={[[1086, 226], [1110, 262], [1236, 214], [1270, 230], [1424, 278], [1450, 220], [1400, 300], [1460, 160]]} p={p} />
          {[0, 1, 2].map((i) => <path key={i} d={`M${1236 + i * 16} 252 h28`} stroke={mix('#8a8a5a', '#6fcf5a', p)} strokeWidth={5} />)}
        </g>
      );
    case 'africa':
      return (
        <g>
          <path d="M240 470 Q300 540 360 560 Q430 590 452 700" stroke={mix('#8f8f8f', '#4fb3e6', p)} strokeWidth={12} fill="none" strokeLinecap="round" opacity={0.9} />
          {[[230, 520], [300, 600], [420, 520], [470, 640], [380, 690], [260, 640]].map(([x, y], i) => <Cracks key={i} x={x} y={y} o={1 - p} />)}
          <WaterTower x={330} y={512} />
          <Box x={276} y={520} w={16} h={12} c="#c9955a" roof="#8a5a33" />
          <Box x={298} y={532} w={14} h={10} c="#c9955a" roof="#8a5a33" />
          <ellipse cx={362} cy={650} rx={10 + p * 30} ry={4 + p * 9} fill="#4fb3e6" opacity={0.3 + p * 0.7} />
          <polygon points={pts([[480, 600], [512, 574], [548, 596], [540, 618]])} fill="#e7c27a" />
          <polygon points={pts([[512, 574], [548, 596], [532, 600]])} fill="#cfa45e" />
          <Grove spots={[[220, 500], [252, 470], [410, 460], [460, 488], [520, 548], [300, 680], [420, 700], [240, 580]]} p={p} kind="acacia" />
          {p < 0.5 && <Bones x={420} y={616} />}
          <Elephant x={466} y={568} />
          {wild('gazelles')?.zone === 'africa' && (() => {
            const [gx, gy] = REGION_POS[wild('gazelles')!.region];
            return <g className="lp-graze"><Gazelle x={gx + 20} y={gy + 6} /><Gazelle x={gx + 34} y={gy + 12} /><Gazelle x={gx + 10} y={gy + 16} /></g>;
          })()}
        </g>
      );
    case 'oceania':
      return (
        <g>
          <polygon points={pts([[880, 520], [1000, 540], [1040, 610], [980, 650], [900, 620]])} fill="#c0663a" opacity={0.75 * (1 - p)} />
          {[[910, 540], [944, 556], [980, 566], [1010, 598], [960, 610], [924, 590], [996, 630]].map(([x, y], i) =>
            i < Math.round((1 - p) * 7) ? <Stump key={i} x={x} y={y} /> : <Tree key={i} x={x} y={y} s={0.7 + p * 0.3} c="#4fae4f" />,
          )}
          {p < 0.75 && <LogTruck x={930} y={640} />}
          <Grove spots={[[730, 600], [756, 560], [790, 520], [828, 504], [760, 640], [800, 680], [846, 640], [860, 560], [820, 590], [880, 700]]} p={Math.max(p, 0.6)} c="#3f9e4f" />
          {[0, 1, 2, 3].map((i) => (
            <g key={i} transform={`translate(${940 + i * 22} ${712 - (i % 2) * 6})`}>
              <path d="M0 0 L-5 8 M0 0 L5 8" stroke="#6b4a30" strokeWidth={1.5} />
              <circle r={8} fill={i / 4 < p ? '#3f9e55' : '#8a8a7a'} />
            </g>
          ))}
        </g>
      );
    case 'antarctica':
      return (
        <g>
          {[[1220, 560, 1.2], [1300, 520, 1.5], [1420, 520, 1.3], [1490, 590, 1.1], [1330, 690, 1], [1440, 700, 1.2]].map(([x, y, sc], i) => (
            <Iceberg key={i} x={x} y={y} s={sc * (0.75 + p * 0.25)} />
          ))}
          {[[1300, 620], [1420, 640], [1360, 590]].slice(0, Math.round((1 - p) * 3)).map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx={22} ry={7} fill="#7fd3ff" opacity={0.85} />
          ))}
          <Box x={1222} y={624} w={26} h={16} c="#e85d3f" />
          <Turbine x={1264} y={622} />
          {facilityOnline(s, 'an-station') && <circle cx={1232} cy={600} r={3} fill="#ffe680" className="lp-blink" />}
          {Array.from({ length: 3 + Math.round(p * 4) }, (_, i) => <Penguin key={i} x={1364 + (i % 4) * 11} y={566 + Math.floor(i / 4) * 12} />)}
          <Seal x={1250} y={660} />
          <Seal x={1470} y={690} />
          {wild('whales')?.zone === 'antarctica' && <Whale x={1530} y={780} />}
        </g>
      );
  }
}

function WeatherGlyph({ at, weather }: { at: Pt; weather: Weather }) {
  const [x, y] = at;
  if (weather === 'clear') return null;
  if (weather === 'heat') {
    return (
      <g className="lp-pulse">
        <circle cx={x} cy={y} r={14} fill="#ffcf5c" />
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return <path key={i} d={`M${x + Math.cos(a) * 19} ${y + Math.sin(a) * 19} L${x + Math.cos(a) * 26} ${y + Math.sin(a) * 26}`} stroke="#ffcf5c" strokeWidth={3} strokeLinecap="round" />;
        })}
      </g>
    );
  }
  const tint = weather === 'storm' ? '#5a5f78' : weather === 'rain' ? '#9aa6b8' : weather === 'fog' ? '#e6ebf2' : '#f4f8ff';
  return (
    <g className="lp-drift">
      <Cloud x={x} y={y} s={0.9} tint={tint} />
      {(weather === 'rain' || weather === 'storm') && (
        <g stroke="#9fd0ff" strokeWidth={2} strokeLinecap="round" className="lp-rain">
          {[-24, -10, 4, 18, 32].map((dx) => <path key={dx} d={`M${x + dx} ${y + 12} l-5 14`} />)}
        </g>
      )}
      {weather === 'storm' && <polygon points={pts([[x + 6, y + 8], [x - 4, y + 26], [x + 4, y + 26], [x - 2, y + 42], [x + 14, y + 20], [x + 6, y + 20]])} fill="#ffe14d" className="lp-flash" />}
      {weather === 'snow' && <g fill="#ffffff">{[-20, -6, 8, 22].map((dx, i) => <circle key={dx} cx={x + dx} cy={y + 16 + (i % 2) * 8} r={2.5} className="lp-snow" />)}</g>}
    </g>
  );
}

const arc = (a: Pt, b: Pt, bend = 0.18) => {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  return `M${a[0]} ${a[1]} Q${mx - dy * bend} ${my + dx * bend} ${b[0]} ${b[1]}`;
};
const centre = (z: ZoneId): Pt => {
  const o = ISLANDS[z].outline;
  return [o.reduce((s, p) => s + p[0], 0) / o.length, o.reduce((s, p) => s + p[1], 0) / o.length];
};

interface Props {
  state: GameState;
  me: { zone: ZoneId; region: string };
  reachable: ZoneId[];
  onZone: (z: ZoneId) => void;
  onRegion: (regionId: string) => void;
  /** Zone to zoom onto when the board opens (arriving from the globe). */
  focus?: ZoneId | null;
  onGlobe?: () => void;
}

/** The world board: a low-poly ocean world you can pan and zoom, alive with the simulation. */
export function WorldBoard({ state, me, reachable, onZone, onRegion, focus, onGlobe }: Props) {
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [gliding, setGliding] = useState(false);

  // Arriving from the globe: start wide, then glide in onto the chosen island.
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => {
      const r = box.current?.getBoundingClientRect();
      if (!r) return;
      const k = 2.1;
      const [cx, cy] = centre(focus);
      setGliding(true);
      setView(clamp({ k, x: r.width / 2 - (cx / W) * r.width * k, y: r.height / 2 - (cy / H) * r.height * k }));
      setTimeout(() => setGliding(false), 1000);
    }, 80);
    return () => clearTimeout(t);
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  const clamp = (v: { k: number; x: number; y: number }) => {
    const r = box.current?.getBoundingClientRect();
    const w = r?.width ?? W, h = r?.height ?? H;
    return { k: v.k, x: Math.min(0, Math.max(w - w * v.k, v.x)), y: Math.min(0, Math.max(h - h * v.k, v.y)) };
  };
  const zoomAt = (factor: number, cx?: number, cy?: number) => {
    const r = box.current!.getBoundingClientRect();
    const px = cx ?? r.width / 2, py = cy ?? r.height / 2;
    setView((v) => {
      const k = Math.min(2.6, Math.max(1, v.k * factor));
      return clamp({ k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k });
    });
  };
  const onWheel = (e: RWE) => {
    const r = box.current!.getBoundingClientRect();
    zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
  };
  const onDown = (e: RPE) => { drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }; };
  const onMove = (e: RPE) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    setView((v) => clamp({ ...v, x: d.vx + dx, y: d.vy + dy }));
  };
  const onUp = () => { setTimeout(() => { drag.current = null; }, 0); };
  /** Clicks only count if the pointer didn't pan the map. */
  const guard = (fn: () => void) => () => { if (!drag.current?.moved) fn(); };

  const ev = state.events.active;
  const closed = ev?.kind === 'shiftingEarth' ? ev.closed : [];
  const opened = ev?.kind === 'shiftingEarth' ? ev.opened : [];
  const isNew = (a: ZoneId, b: ZoneId) => opened.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  const c = state.world.caravan;
  const raft: Pt = (() => {
    const a = ISLANDS[c.zone].dock;
    if (!c.to) return a;
    const b = ISLANDS[c.to].dock;
    const t = Math.min(1, Math.max(0, 1 - (c.arriveAt - state.now) / 20_000));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  })();
  const pct = (p: Pt): CSSProperties => ({ left: `${(p[0] / W) * 100}%`, top: `${(p[1] / H) * 100}%` });

  return (
    <div className={`board paint ${view.k >= 1.4 ? 'is-zoomed' : ''}`} ref={box} onWheel={onWheel} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}>
      <div className={`board__view ${gliding ? 'is-gliding' : ''}`} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, ['--ik' as string]: 1 / view.k }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="board__svg" aria-label="World map">
          <defs>
            <radialGradient id="wb-sea" cx="50%" cy="38%" r="70%">
              <stop offset="0%" stopColor="#5fc2f0" />
              <stop offset="60%" stopColor="#2f8fd6" />
              <stop offset="100%" stopColor="#1d5fa8" />
            </radialGradient>
            <linearGradient id="wb-rim" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#1f6fb8" />
              <stop offset="1" stopColor="#0f3f78" />
            </linearGradient>
          </defs>
          {/* the planet's curved rim, then the sea */}
          <ellipse cx={800} cy={486} rx={790} ry={420} fill="url(#wb-rim)" />
          <ellipse cx={800} cy={462} rx={790} ry={420} fill="url(#wb-sea)" />
          <ellipse cx={800} cy={462} rx={790} ry={420} fill="none" stroke="#bfeaff" strokeWidth={4} opacity={0.6} />
          <g opacity={0.35} stroke="#e8f8ff" strokeWidth={2.5} strokeLinecap="round" fill="none" className="lp-waves">
            {Array.from({ length: 22 }, (_, i) => {
              const x = 120 + ((i * 271) % 1360), y = 120 + ((i * 157) % 680);
              return <path key={i} d={`M${x} ${y} q8 -5 16 0 t16 0`} />;
            })}
          </g>

          {/* currents carrying pollution between zones */}
          {FLOWS.map((f, i) => {
            const amt = state.world.flowNow[i] ?? 0;
            if (amt < 0.02) return null;
            return <path key={`f${i}`} d={arc(centre(f.from), centre(f.to), 0.12)} className="wb-flow" stroke={FLOW_COLOR[f.what]} strokeWidth={3 + amt * 10} opacity={Math.min(0.75, 0.2 + amt * 1.2)}><title>{`${f.what} via ${f.via}`}</title></path>;
          })}

          {/* sea lanes */}
          {closed.map(([a, b]) => <path key={`x${a}${b}`} d={arc(ISLANDS[a].dock, ISLANDS[b].dock)} className="wb-route wb-route--closed" />)}
          {state.routes.map(([a, b]) => {
            const mine = a === me.zone || b === me.zone;
            return <path key={a + b} d={arc(ISLANDS[a].dock, ISLANDS[b].dock)} className={`wb-route ${mine ? 'wb-route--mine' : ''} ${isNew(a, b) ? 'wb-route--new' : ''} ${routeStormy(state, a, b) ? 'wb-route--storm' : ''}`} />;
          })}

          {/* islets and drifting rocks for scale */}
          <Slab outline={[[600, 452], [630, 440], [652, 456], [628, 472]]} depth={18} top="#6fbf5a" cliff="#9a6a43"><Tree x={626} y={456} s={0.7} /></Slab>
          <Slab outline={[[1090, 410], [1118, 400], [1136, 416], [1108, 428]]} depth={16} top="#7cc457" cliff="#9a6a43"><Pine x={1112} y={414} s={0.6} /></Slab>
          <Slab outline={[[60, 420], [96, 404], [118, 430], [84, 446]]} depth={30} top="#6fbf5a" cliff="#8a5a3a"><Tree x={88} y={428} s={0.8} /></Slab>
          <Slab outline={[[560, 820], [592, 806], [612, 826], [580, 838]]} depth={16} top="#7cc457" cliff="#9a6a43" />
          {[[40, 300], [1560, 300], [1500, 160], [120, 760], [1540, 820], [30, 560]].map(([x, y], i) => <Rock key={i} x={x} y={y} s={1 + (i % 3) * 0.3} />)}
          {[[1190, 470], [1520, 470], [1100, 760], [1560, 720]].map(([x, y], i) => <Iceberg key={i} x={x} y={y} s={0.45} />)}

          {/* continents, back row first */}
          {(['americas', 'europe', 'asia', 'africa', 'oceania', 'antarctica'] as ZoneId[]).map((z) => {
            const d = ISLANDS[z];
            const p = zoneProgress(state.zones[z]);
            return (
              <g key={z} className={`wb-island ${z === me.zone ? 'is-here' : ''}`}>
                <Slab outline={d.outline} depth={d.depth} top={mix(d.top[0], d.top[1], p)} cliff={d.cliff}>
                  <Ground z={z} outline={d.outline} p={p} />
                  <Features z={z} p={p} s={state} />
                </Slab>
                {state.incidents.active[z] && <circle cx={centre(z)[0]} cy={centre(z)[1]} r={70} fill="#ff5a3c" opacity={0.18} className="lp-pulse" />}
                <WeatherGlyph at={d.sky} weather={localSeason(state, z).weather} />
              </g>
            );
          })}

          {/* the Driftwood Traders' raft */}
          <g transform={`translate(${raft[0]} ${raft[1] + 18})`}>
            <title>Driftwood Traders{c.stalled ? ` — ${c.stalled}` : ''}</title>
            <g className="lp-bob">
              <polygon points={pts([[-16, 0], [16, 0], [12, 7], [-12, 7]])} fill="#8a5a33" stroke="#3b2414" strokeWidth={1.2} />
              <path d="M0 0 L0 -22 M0 -21 L13 -6 L0 -6" fill="#f3e2b8" stroke="#3b2414" strokeWidth={1.2} />
            </g>
          </g>

          {/* clouds drift over everything */}
          <g className="lp-drift-slow">
            <Cloud x={90} y={130} s={1.4} />
            <Cloud x={1500} y={110} s={1.2} tint="#fff4f6" />
            <Cloud x={700} y={860} s={1.3} />
            <Cloud x={1420} y={860} s={1.1} tint="#fff4f6" />
            <Cloud x={60} y={830} s={1.2} />
          </g>
        </svg>

        {/* interactive layer */}
        {REGIONS.map((r) => {
          const p = REGION_POS[r.id];
          const who = state.players.filter((pl) => pl.region === r.id && pl.zone === r.zone);
          const mine = r.zone === me.zone;
          const go = mine || reachable.includes(r.zone);
          return (
            <button
              key={r.id}
              className={`wb-region ${r.id === me.region ? 'is-here' : ''} ${mine ? 'is-mine' : ''}`}
              style={pct(p)}
              disabled={!go}
              title={`${r.name} — ${ZONES[r.zone].name}`}
              onClick={guard(() => (mine ? onRegion(r.id) : onZone(r.zone)))}
            >
              <span className="wb-region__dot" />
              <span className="wb-region__name">{r.name}</span>
              {who.length > 0 && <span className="wb-region__who">{who.map((pl) => <img key={pl.id} src={`/ibas/${pl.iba}.png`} alt={pl.id} className={pl.downedAt ? 'is-down' : ''} />)}</span>}
            </button>
          );
        })}
        {WILDLIFE.filter((w) => ['turtles', 'shorebirds'].includes(w.id)).map((w) => {
          const at = state.world.wildlife[w.id];
          const p = REGION_POS[at.region];
          return <span key={w.id} className="wb-wild" style={pct([p[0] + 28, p[1] - 22])} title={w.name}>{w.icon}</span>;
        })}
        {ZONE_IDS.map((z) => {
          const p = zoneProgress(state.zones[z]);
          const inc = state.incidents.active[z];
          const critical = state.world.pressure[z] >= 100 && !inc;
          const canGo = reachable.includes(z);
          return (
            <button
              key={z}
              className={`wb-pin ${z === me.zone ? 'is-here' : ''} ${canGo ? 'is-reachable' : ''} ${state.zones[z].reachedFull ? 'is-full' : ''}`}
              style={pct(ISLANDS[z].dock)}
              disabled={z !== me.zone && !canGo}
              onClick={guard(() => onZone(z))}
            >
              <span className="wb-pin__ring" style={{ ['--p' as string]: `${p * 360}deg` }}><span>{Math.round(p * 100)}</span></span>
              <span className="wb-pin__label">
                <b>{ZONES[z].name}</b>
                <small>{ZONES[z].crisis}</small>
              </span>
              {inc && <span className="wb-pin__alert" title={inc.label}>!</span>}
              {critical && <span className="wb-pin__alert wb-pin__alert--critical" title="Pressure is critical">!</span>}
              {state.zones[z].reachedFull && <span className="wb-pin__star">★</span>}
            </button>
          );
        })}
      </div>

      <div className="board__tools">
        <button className="icon-btn" onClick={() => zoomAt(1.25)} title="Zoom in" aria-label="Zoom in">＋</button>
        <button className="icon-btn" onClick={() => zoomAt(1 / 1.25)} title="Zoom out" aria-label="Zoom out">－</button>
        <button className="icon-btn" onClick={() => setView({ k: 1, x: 0, y: 0 })} title="Reset view" aria-label="Reset view">⟲</button>
        {onGlobe && <button className="icon-btn" onClick={onGlobe} title="Back to the globe" aria-label="Back to the globe">🌐</button>}
      </div>
      <p className="board__hint">Scroll to zoom · drag to pan · tap a region to go there</p>
    </div>
  );
}

