import type { ReactNode } from 'react';
import type { GameState, ZoneId } from '../game/types';
import { ZONES } from '../data/content';
import { type Weather } from '../data/world';
import { localSeason } from '../game/world';
import { regionProgress, stepsLeft } from '../game/store';
import {
  Acacia, BearTrap, Bones, Boat, Boulder, Box, Elephant, Excavator, Fern, Gazelle, Iceberg, LogTruck, Pagoda, Penguin, Pine, PowerCell, Rock,
  Scatter, Seal, SeedVault, Smoke, SolarArray, Stump, Trash, Tree, Turbine, WaterTower, mix, pts, shade, type Pt,
} from './lowpoly';

// One zone, presented as a floating-island diorama: a faceted top, a grassy (or icy) lip and a
// tapering rock base. Everything on top is keyed to the zone's restoration.

const W = 800, H = 640, CX = 400, CY = 286, RX = 344, RY = 166, N = 22;
/** Props are drawn a touch larger than the island grid, like a diorama. */
const FS = 1.14;

/** Rim points with a gentle deterministic wobble; index 0 is the right edge, going clockwise (front = lower half). */
const RIM: Pt[] = Array.from({ length: N }, (_, i) => {
  const a = (i / N) * Math.PI * 2;
  const j = 1 + (((i * 37) % 9) / 9 - 0.5) * 0.08;
  return [CX + Math.cos(a) * RX * j, CY + Math.sin(a) * RY * j];
});
const isFront = (i: number) => Math.sin((i / N) * Math.PI * 2) > -0.05 || Math.sin(((i + 1) / N) * Math.PI * 2) > -0.05;

interface Look {
  top: [string, string];
  lip: [string, string];
  rock: string;
  /** Rim segments (inclusive range) where water reaches the front edge. */
  water?: [number, number];
  waterColor?: [string, string];
  icon: string;
}

const LOOK: Record<ZoneId, Look> = {
  americas: { top: ['#9aa66a', '#78c256'], lip: ['#7a9a4a', '#5cae44'], rock: '#8f6644', water: [3, 6], waterColor: ['#5a8494', '#3aa0de'], icon: '🌊' },
  asia: { top: ['#a4a07a', '#76c05e'], lip: ['#7d9a52', '#5cae44'], rock: '#8a6244', water: [8, 10], waterColor: ['#5f8a8a', '#3aa8d8'], icon: '♻️' },
  europe: { top: ['#c4a564', '#82c75a'], lip: ['#8aa04e', '#5cae44'], rock: '#8f6644', icon: '🏭' },
  africa: { top: ['#e2ae4e', '#b2d25c'], lip: ['#c79a44', '#8cbf4a'], rock: '#a56a40', icon: '☀️' },
  oceania: { top: ['#b9824e', '#58b24e'], lip: ['#6f9a44', '#4aa83e'], rock: '#93603e', icon: '🌳' },
  antarctica: { top: ['#dcebf3', '#f5fbff'], lip: ['#bfe0f0', '#d9effa'], rock: '#7fb8d8', water: [1, 10], waterColor: ['#3f86b8', '#4fb3e6'], icon: '❄️' },
};

function Island({ zone, p, children }: { zone: ZoneId; p: number; children: ReactNode }) {
  const L = LOOK[zone];
  const top = mix(L.top[0], L.top[1], p);
  const lip = mix(L.lip[0], L.lip[1], p);
  const icy = zone === 'antarctica';
  const lipH = 26;
  const inWater = (i: number) => !!L.water && i >= L.water[0] && i <= L.water[1];
  const water = L.waterColor ? mix(L.waterColor[0], L.waterColor[1], p) : '#3aa0de';
  // The rock base: two rings tapering to a point, faceted.
  const ring1 = RIM.map(([x, y], i): Pt => [CX + (x - CX) * 0.86, y + lipH + 48 + (i % 3) * 6]);
  const ring2 = RIM.map(([x, y], i): Pt => [CX + (x - CX) * 0.56, y + lipH + 104 + (i % 2) * 10]);
  const tip: Pt = [CX + 10, CY + RY + 186];
  const lipPt = (q: Pt): Pt => [q[0], q[1] + lipH];
  return (
    <g>
      <ellipse cx={CX} cy={H - 24} rx={210} ry={18} fill="#000" opacity={0.08} />
      {RIM.map((_, i) => {
        if (!isFront(i)) return null;
        const j = (i + 1) % N;
        const a = lipPt(RIM[i]), b = lipPt(RIM[j]);
        const c1 = (i % 3) * 0.06 - 0.06;
        return (
          <g key={`r${i}`}>
            <polygon points={pts([a, b, ring1[j], ring1[i]])} fill={shade(L.rock, c1)} />
            <polygon points={pts([ring1[i], ring1[j], ring2[j], ring2[i]])} fill={shade(L.rock, c1 - 0.12)} />
            <polygon points={pts([ring2[i], ring2[j], tip])} fill={shade(L.rock, c1 - 0.24)} />
          </g>
        );
      })}
      {/* the lip: soil and grass, ice, or water where the sea meets the edge */}
      {RIM.map((q, i) => {
        if (!isFront(i)) return null;
        const r = RIM[(i + 1) % N];
        const f = inWater(i) ? shade(water, -0.1 - (i % 2) * 0.05) : shade(lip, -(i % 2) * 0.08);
        return (
          <g key={`l${i}`}>
            <polygon points={pts([q, r, lipPt(r), lipPt(q)])} fill={f} />
            {!icy && !inWater(i) && <polygon points={pts([lipPt(q), lipPt(r), [r[0], r[1] + lipH + 10], [q[0], q[1] + lipH + 10]])} fill={shade(L.rock, 0.08)} />}
          </g>
        );
      })}
      {/* faceted top */}
      {RIM.map((q, i) => (
        <polygon key={`t${i}`} points={pts([[CX, CY], q, RIM[(i + 1) % N]])} fill={shade(top, ((i % 3) - 1) * 0.04)} />
      ))}
      <polygon points={pts(RIM)} fill="none" stroke={shade(top, 0.2)} strokeWidth={2} strokeLinejoin="round" opacity={0.5} />
      {L.water && (
        <path
          d={`M${RIM[L.water[0]][0]} ${RIM[L.water[0]][1]} ${RIM.slice(L.water[0], L.water[1] + 2).map((q) => `L${q[0]} ${q[1]}`).join(' ')} Q${CX + (zone === 'asia' ? -170 : zone === 'antarctica' ? 0 : 170)} ${CY + (zone === 'antarctica' ? 40 : 70)} ${RIM[L.water[0]][0]} ${RIM[L.water[0]][1]} Z`}
          fill={water}
          opacity={0.95}
        />
      )}
      {children}
    </g>
  );
}

const Cracks = ({ x, y, o, s = 1 }: { x: number; y: number; o: number; s?: number }) =>
  o <= 0.02 ? null : (
    <path transform={`translate(${x} ${y}) scale(${s})`} d="M0 0 l18 7 l14 -10 m-14 10 l5 16 l18 3 m-37 -19 l-16 13 l-8 -8 m24 -5 l-3 -14" stroke="#8a5a2a" strokeWidth={2} fill="none" opacity={o} />
  );

const Tiles = ({ x, y, cols, rows, o, c }: { x: number; y: number; cols: number; rows: number; o: number; c: string }) =>
  o <= 0.02 ? null : (
    <g opacity={o}>
      {Array.from({ length: cols * rows }, (_, k) => {
        const i = k % cols, j = Math.floor(k / cols);
        const tx = x + i * 30 - j * 14, ty = y + j * 16 + ((i * 7) % 3);
        return (
          <g key={k}>
            <polygon points={pts([[tx, ty], [tx + 26, ty], [tx + 20, ty + 13], [tx - 6, ty + 13]])} fill={shade(c, ((i + j) % 3) * 0.05)} stroke={shade(c, -0.3)} strokeWidth={1.2} />
            <polygon points={pts([[tx - 6, ty + 13], [tx + 20, ty + 13], [tx + 20, ty + 17], [tx - 6, ty + 17]])} fill={shade(c, -0.25)} />
          </g>
        );
      })}
    </g>
  );

function Features({ zone, p, s }: { zone: ZoneId; p: number; s: GameState }) {
  const alive = (n: number) => Math.max(1, Math.round(n * (0.3 + p * 0.7)));
  const S = (k: number, node: ReactNode, x: number, y: number) => <g transform={`translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})`}>{node}</g>;
  switch (zone) {
    case 'americas':
      return (
        <g>
          {[[160, 250, 26, 70], [190, 240, 22, 96], [216, 248, 26, 60], [246, 236, 20, 84], [270, 246, 24, 56]].map(([x, y, w, h], i) => (
            <Box key={i} x={x} y={y} w={w} h={h} d={10} c={mix('#7d808a', '#a9b8c4', p)} />
          ))}
          <Box x={300} y={252} w={34} h={30} c="#9a4a32" />
          <Box x={312} y={226} w={11} h={70} d={6} c="#5a3a2e" />
          <Box x={338} y={232} w={11} h={60} d={6} c="#5a3a2e" />
          {S(1.6, <Smoke x={318} y={152} o={1 - p} />, 318, 152)}
          {S(1.4, <Smoke x={344} y={168} o={(1 - p) * 0.8} />, 344, 168)}
          <path d="M380 210 Q420 260 470 290 Q520 320 560 400" stroke={mix('#5a8494', '#3aa0de', p)} strokeWidth={30} fill="none" strokeLinecap="round" />
          <rect x={440} y={250} width={34} height={24} rx={8} fill="#8a96a1" stroke="#3d4650" strokeWidth={2} />
          {p < 0.75 && <path d="M462 272 q6 18 -2 40" stroke="#5a4a2a" strokeWidth={10} fill="none" opacity={1 - p} />}
          {S(2.2, <Boat x={590} y={392} c="#a8442e" />, 590, 392)}
          <Trash x={520} y={400} n={Math.round((1 - p) * 18)} spread={52} seed={3} />
          {p < 0.6 && <g opacity={1 - p}><circle cx={500} cy={420} r={12} fill="none" stroke="#1d1f24" strokeWidth={6} /><rect x={560} y={430} width={22} height={9} rx={4} fill="#9be3ff" transform="rotate(-15 570 434)" /></g>}
          {p > 0.45 && [0, 1, 2, 3, 4].map((i) => <polygon key={i} points={pts([[580 + i * 16, 442], [586 + i * 16, 426], [592 + i * 16, 442]])} fill={['#ff8fa3', '#ffd166', '#c084fc'][i % 3]} />)}
          {[[150, 300], [130, 340], [200, 330], [620, 230], [660, 260], [580, 220], [250, 380]].slice(0, alive(7)).map(([x, y], i) => (i % 2 ? <Pine key={i} x={x} y={y} s={2.4} /> : <Tree key={i} x={x} y={y} s={2.4} />))}
          {[[380, 350], [420, 330]].map(([x, y], i) => <Rock key={i} x={x} y={y} s={2} c="#8a8a80" />)}
        </g>
      );
    case 'asia':
      return (
        <g>
          {[[150, 236, 24, 80], [178, 226, 26, 104], [208, 236, 22, 70], [234, 230, 24, 90]].map(([x, y, w, h], i) => (
            <Box key={i} x={x} y={y} w={w} h={h} d={10} c={mix('#7a7a86', '#9ab0bf', p)} />
          ))}
          {S(2.3, <Pagoda x={360} y={232} />, 360, 232)}
          <Box x={170} y={316} w={40} h={26} c="#e9d6a8" roof="#b5482f" />
          <Box x={224} y={300} w={34} h={22} c="#f1e3c4" roof="#c0563d" />
          {S(0.55 + (1 - p) * 0.45, (
            <g>
              <polygon points={pts([[420, 380], [470, 260], [540, 200], [620, 230], [690, 330], [660, 390]])} fill="#8f7f66" />
              <polygon points={pts([[540, 200], [620, 230], [690, 330], [600, 380]])} fill="#76695a" />
              <Trash x={560} y={300} n={60} spread={90} seed={4} />
              {[[500, 320], [600, 280], [640, 350], [540, 360], [580, 240]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx={9} ry={7} fill={i % 2 ? '#1d1f24' : '#eef0f2'} />)}
            </g>
          ), 560, 380)}
          {p < 0.85 && S(2.2, <Excavator x={560} y={340} />, 560, 340)}
          <path d="M330 250 Q290 300 300 340 Q300 380 230 430" stroke={mix('#5f8a8a', '#3aa8d8', p)} strokeWidth={28} fill="none" strokeLinecap="round" />
          <Trash x={280} y={380} n={Math.round((1 - p) * 14)} spread={30} seed={8} />
          {[[130, 290], [400, 300], [460, 210], [700, 280], [380, 380], [140, 360]].slice(0, alive(6)).map(([x, y], i) => <Tree key={i} x={x} y={y} s={2.4} />)}
        </g>
      );
    case 'europe':
      return (
        <g>
          <Box x={180} y={290} w={70} h={48} d={18} c="#e6c98a" roof="#5a5f78" />
          <Box x={200} y={250} w={14} h={30} d={6} c="#e6c98a" />
          <Box x={380} y={270} w={60} h={40} c="#9a4a32" />
          <Box x={446} y={262} w={40} h={30} c="#a8563a" />
          <Box x={402} y={240} w={12} h={60} d={6} c="#5a3a2e" />
          {S(1.5, <Smoke x={410} y={170} o={1 - p} />, 410, 170)}
          {p < 0.7 && [0, 1, 2, 3].map((i) => <rect key={i} x={346 + i * 13} y={286} width={11} height={16} rx={3} fill="#c0563d" stroke="#5a2a1a" strokeWidth={1} />)}
          <polygon points={pts([[480, 320], [640, 300], [690, 380], [560, 420], [470, 390]])} fill={mix('#c9955a', '#86c95a', p)} />
          <Cracks x={520} y={340} o={1 - p} s={1.4} />
          <Cracks x={600} y={370} o={1 - p} s={1.2} />
          <path d="M470 220 Q500 300 470 360 Q450 400 420 440" stroke={mix('#c8743a', '#3aa0de', p)} strokeWidth={22} fill="none" strokeLinecap="round" />
          {S(2.2, <Turbine x={620} y={250} />, 620, 250)}
          {S(2, <Turbine x={680} y={270} />, 680, 270)}
          {[[130, 280], [150, 330], [290, 240], [320, 300], [700, 330], [260, 380], [560, 240]].slice(0, alive(7)).map(([x, y], i) => <Pine key={i} x={x} y={y} s={2.5} />)}
        </g>
      );
    case 'africa':
      return (
        <g>
          <Tiles x={180} y={270} cols={7} rows={5} o={1 - p} c="#e3b05a" />
          <polygon points={pts([[640, 200], [700, 240], [330, 450], [250, 440]])} fill={mix('#9a9a96', '#3aa0de', p)} opacity={0.9} />
          {p < 0.5 && Array.from({ length: 8 }, (_, i) => <polygon key={i} points={pts([[600 - i * 44, 250 + i * 24], [616 - i * 44, 246 + i * 24], [612 - i * 44, 258 + i * 24]])} fill="#b9b9b4" />)}
          {S(2.6, <WaterTower x={350} y={250} />, 350, 250)}
          {S(2.8, <Elephant x={500} y={250} />, 500, 250)}
          {p < 0.55 && S(2.4, <Bones x={250} y={360} />, 250, 360)}
          {[[150, 290], [210, 230], [640, 280], [700, 320], [420, 380], [560, 400]].slice(0, alive(6)).map(([x, y], i) => <Acacia key={i} x={x} y={y} s={2.4} />)}
          {s.world.wildlife.gazelles?.zone === 'africa' && <g className="lp-graze">{[[300, 300], [320, 310], [290, 316]].map(([x, y], i) => <g key={i}>{S(1.8, <Gazelle x={x} y={y} />, x, y)}</g>)}</g>}
          {[[460, 320], [600, 380]].map(([x, y], i) => <Rock key={i} x={x} y={y} s={1.8} c="#c9955a" />)}
        </g>
      );
    case 'oceania':
      return (
        <g>
          {[[130, 290], [170, 250], [220, 220], [280, 200], [340, 190], [400, 185], [460, 190], [520, 200], [580, 215], [630, 240], [680, 275]].map(([x, y], i) =>
            i % 2 ? <Pine key={i} x={x} y={y} s={2.6} c="#3f8f45" /> : <Tree key={i} x={x} y={y} s={2.8} c="#4fae4f" />,
          )}
          <polygon points={pts([[260, 290], [560, 280], [640, 380], [420, 450], [220, 400]])} fill={mix('#b8784a', '#58b24e', p)} />
          {[[300, 320], [360, 300], [420, 330], [480, 310], [540, 340], [330, 380], [450, 390], [520, 400], [390, 360]].map(([x, y], i) =>
            i < Math.round((1 - p) * 9) ? <g key={i}>{S(2.1, <Stump x={x} y={y} />, x, y)}</g> : <Tree key={i} x={x} y={y} s={1.2 + p} c="#4fae4f" />,
          )}
          {p < 0.6 && [[560, 360], [580, 374]].map(([x, y], i) => <rect key={i} x={x - 30} y={y - 6} width={60} height={12} rx={6} fill={i ? '#8a5a33' : '#a8733f'} transform={`rotate(${i ? -12 : 8} ${x} ${y})`} />)}
          {p < 0.75 && S(2.4, <LogTruck x={360} y={350} />, 360, 350)}
          <g transform="translate(600 356)">
            <ellipse cx={0} cy={-10} rx={9} ry={11} fill="#8a6a4a" />
            <circle cx={0} cy={-24} r={7} fill="#9a7a5a" />
            <circle cx={-6} cy={-29} r={3} fill="#9a7a5a" /><circle cx={6} cy={-29} r={3} fill="#9a7a5a" />
            <circle cx={-2} cy={-24} r={1} fill="#1d2433" /><circle cx={3} cy={-24} r={1} fill="#1d2433" />
          </g>
        </g>
      );
    case 'antarctica':
      return (
        <g>
          {[[200, 250, 3.4], [300, 220, 4.2], [420, 210, 4.8], [540, 225, 4], [640, 255, 3.2], [250, 300, 2.4]].map(([x, y, k], i) => (
            <Iceberg key={i} x={x} y={y} s={k * (0.8 + p * 0.2)} />
          ))}
          <path d="M150 320 Q170 270 210 270 Q250 270 260 320 Z" fill="#7fb8d8" />
          <path d="M175 320 Q190 290 210 290 Q232 290 240 320 Z" fill="#2f5f86" />
          {[[360, 360], [500, 370]].slice(0, Math.round((1 - p) * 2)).map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx={40} ry={11} fill="#5fb3e0" opacity={0.9} />)}
          <Box x={600} y={310} w={44} h={28} d={14} c="#e85d3f" />
          {S(1.8, <Turbine x={672} y={310} />, 672, 310)}
          {Array.from({ length: 3 + Math.round(p * 4) }, (_, i) => <g key={i}>{S(2, <Penguin x={300 + (i % 4) * 16} y={330 + Math.floor(i / 4) * 16} />, 300 + (i % 4) * 16, 330 + Math.floor(i / 4) * 16)}</g>)}
          {S(2, <Seal x={470} y={410} />, 470, 410)}
          {[[350, 440, 1], [560, 450, 0.8], [250, 430, 0.7]].map(([x, y, k], i) => <Iceberg key={i} x={x} y={y} s={k} />)}
        </g>
      );
  }
}

const DRY: Partial<Record<ZoneId, boolean>> = { africa: true, europe: true };

/** Painterly dressing shared by every land island: clutter on top, boulders and ferns along the rim. */
function Dressing({ zone, p }: { zone: ZoneId; p: number }) {
  if (zone === 'antarctica') {
    return <g>{[[160, 360], [640, 370], [700, 300]].map(([x, y], i) => <Boulder key={i} x={x} y={y} s={1.2} c="#dfeef6" />)}</g>;
  }
  const rim = [3, 5, 7, 9, 11, 13, 16, 19].map((i) => RIM[i]);
  return (
    <g>
      <Scatter x={170} y={250} w={460} h={170} n={34} seed={zone.length} p={p} dry={DRY[zone]} />
      {rim.map(([x, y], i) => (
        i % 3 === 0 ? <Boulder key={i} x={x + (CX - x) * 0.08} y={y + (CY - y) * 0.12} s={1.1 + (i % 2) * 0.4} c={DRY[zone] ? '#a8957a' : '#8f8a84'} />
          : <Fern key={i} x={x + (CX - x) * 0.07} y={y + (CY - y) * 0.1} s={1.1 + (i % 2) * 0.3} c={mix('#8a9a3a', '#5f9a2e', p)} />
      ))}
    </g>
  );
}

/** Restoration made visible: each zone's Iba tech appears once the region is saved. */
function Facility({ zone, s }: { zone: ZoneId; s: GameState }) {
  switch (zone) {
    case 'oceania': return s.zones[zone].reachedFull ? <SeedVault x={610} y={330} s={1.3} /> : null;
    case 'africa': return s.zones[zone].reachedFull ? <SolarArray x={540} y={350} s={1.2} /> : null;
    case 'antarctica': return s.zones[zone].reachedFull ? <SolarArray x={470} y={300} s={1} panels={1} /> : null;
    case 'asia': return s.zones[zone].reachedFull ? <g><PowerCell x={470} y={360} s={1.3} /><PowerCell x={510} y={372} s={1.1} /></g> : null;
    case 'europe': return s.zones[zone].reachedFull ? <g><PowerCell x={520} y={300} s={1.2} /><SolarArray x={300} y={380} s={0.9} panels={1} /></g> : null;
    case 'americas': return s.zones[zone].reachedFull ? <g><PowerCell x={640} y={330} s={1.1} /><SolarArray x={170} y={380} s={0.9} panels={1} /></g> : null;
  }
}

/** Human leftovers: traps and junk that disappear as the zone is cleaned up. */
function Ruins({ zone, p }: { zone: ZoneId; p: number }) {
  if (p > 0.6) return null;
  const at: Partial<Record<ZoneId, Pt>> = { oceania: [250, 330], africa: [430, 410], americas: [210, 400], europe: [330, 420] };
  const q = at[zone];
  return q ? <g opacity={1 - p * 1.4}><BearTrap x={q[0]} y={q[1]} s={1.4} /></g> : null;
}

function Weather({ weather }: { weather: Weather }) {
  if (weather === 'clear') return null;
  const x = 640, y = 90;
  if (weather === 'heat') {
    // The sun holds still in its corner of the sky.
    return (
      <g>
        <circle cx={x} cy={y} r={22} fill="#ffcf5c" />
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return <path key={i} d={`M${x + Math.cos(a) * 30} ${y + Math.sin(a) * 30} L${x + Math.cos(a) * 40} ${y + Math.sin(a) * 40}`} stroke="#ffcf5c" strokeWidth={4} strokeLinecap="round" />;
        })}
      </g>
    );
  }
  const tint = weather === 'storm' ? '#6a6f88' : weather === 'rain' ? '#a8b2c2' : '#f4f8ff';
  return (
    <g className="lp-drift">
      <polygon points={pts([[x - 50, y], [x - 30, y - 26], [x, y - 34], [x + 30, y - 22], [x + 52, y]])} fill={tint} />
      <polygon points={pts([[x - 50, y], [x + 52, y], [x + 34, y + 12], [x - 34, y + 12]])} fill={shade(tint, -0.15)} />
      {(weather === 'rain' || weather === 'storm') && <g stroke="#7fb8e8" strokeWidth={3} strokeLinecap="round" className="lp-rain">{[-30, -12, 6, 24].map((dx) => <path key={dx} d={`M${x + dx} ${y + 18} l-6 18`} />)}</g>}
      {weather === 'snow' && <g fill="#ffffff">{[-28, -8, 12, 30].map((dx, i) => <circle key={dx} cx={x + dx} cy={y + 24 + (i % 2) * 10} r={3.5} className="lp-snow" />)}</g>}
    </g>
  );
}

interface Props {
  state: GameState;
  zone: ZoneId;
  meId: string;
  onEnter: () => void;
}

/** The zoomed-in view of a single zone, as a floating island. */
/**
 * Zones with a painted island: the artwork replaces the drawn island (and its floating rocks, which the
 * painting has its own of). Placed in the same 800×640 frame, over the same island footprint.
 */
type IslandArt = {
  src: string; x: number; y: number; w: number; h: number;
  /** Where smoke keeps rising from the painting's plumes (frame units). */
  smoke?: [number, number][];
  /** Where the zone marker sits on the island, as % of the frame. */
  pin?: { left: number; top: number };
  /** The healed island, cross-faded in (and the smoke faded out) once the region is saved. */
  restored?: { src: string; x: number; y: number; w: number; h: number };
};
const ISLAND_ART: Partial<Record<ZoneId, IslandArt>> = {
  americas: {
    src: '/games/americas/island.webp', x: 20, y: 130, w: 760, h: 760 / 1.5306,
    smoke: [[318, 152], [282, 206], [588, 160]],
    pin: { left: 50, top: 43.5 },
    restored: { src: '/games/americas/island-restored.webp', x: 20, y: 195, w: 760, h: 760 / 1.8594 },
  },
  africa: {
    src: '/games/africa/island.webp', x: 2, y: 150, w: 736, h: 736 / 1.5953,
    pin: { left: 48.5, top: 43.5 },
    restored: { src: '/games/africa/island-restored.webp', x: 1, y: 136, w: 733, h: 733 / 1.5480 },
  },
  asia: {
    src: '/games/asia/island.webp', x: 20, y: 168, w: 760, h: 760 / 1.7716,
    smoke: [[372, 186], [560, 184]],
    pin: { left: 47, top: 50 },
    restored: { src: '/games/asia/island-restored.webp', x: 27, y: 227, w: 749, h: 749 / 2.0349 },
  },
  antarctica: {
    src: '/games/antarctica/island.webp', x: 22, y: 164, w: 756, h: 756 / 1.7528,
    pin: { left: 39, top: 43 },
    restored: { src: '/games/antarctica/island-restored.webp', x: 20, y: 190, w: 760, h: 760 / 1.9184 },
  },
  oceania: {
    src: '/games/oceania/island.webp', x: 20, y: 185, w: 760, h: 760 / 1.8699,
    pin: { left: 52, top: 44 },
    restored: { src: '/games/oceania/island-restored.webp', x: 22, y: 135, w: 754, h: 754 / 1.7294 },
  },
  europe: {
    src: '/games/europe/island.webp', x: 30, y: 112, w: 740, h: 740 / 1.4325,
    pin: { left: 56, top: 54 },
    restored: { src: '/games/europe/island-restored.webp', x: 30, y: 130, w: 740, h: 740 / 1.5510 },
  },
};

/** Low-poly puffs that keep drifting up and away from a painted plume, so the smoke never just stops. */
function SmokePuffs({ at }: { at: [number, number][] }) {
  const PUFFS = 4;
  return (
    <g className="dio-smoke" aria-hidden>
      <defs>
        <filter id="dio-smoke-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" /></filter>
      </defs>
      {at.flatMap(([x, y], i) => Array.from({ length: PUFFS }, (_, k) => (
        <g key={`${i}-${k}`} transform={`translate(${x} ${y})`}>
          <g className="dio-smoke__puff" filter="url(#dio-smoke-soft)" style={{ animationDelay: `${-(k * 4.4) / PUFFS - i * 0.7}s` }}>
            {/* Colours sampled from the painted smoke: a shaded underside and a lit top. */}
            <polygon points="-14,-4 -8,-13 4,-15 14,-7 15,5 6,13 -7,13 -15,5" fill="#a99fac" />
            <polygon points="-8,-13 4,-15 14,-7 2,-3 -6,-4" fill="#c4bcc6" />
          </g>
        </g>
      )))}
    </g>
  );
}

export function ZoneDiorama({ state, zone, meId, onEnter }: Props) {
  const p = regionProgress(state, zone);
  const me = state.players.find((x) => x.id === meId)!;
  const ls = localSeason(state, zone);
  const art = ISLAND_ART[zone];
  return (
    <div className="diorama" key={zone}>
      <svg viewBox={`0 0 ${W} ${H}`} className="diorama__svg" aria-label={`${ZONES[zone].name} diorama`}>
        <g className="lp-drift-slow" opacity={0.9}>
          <polygon points={pts([[70, 150], [100, 120], [140, 118], [170, 150]])} fill="#ffffff" />
          <polygon points={pts([[70, 150], [170, 150], [150, 162], [86, 162]])} fill="#e8edf2" />
          <polygon points={pts([[660, 190], [690, 168], [728, 172], [752, 196]])} fill="#ffffff" />
          <polygon points={pts([[660, 190], [752, 196], [734, 206], [676, 204]])} fill="#e8edf2" />
        </g>
        <Weather weather={ls.weather} />
        {!art && [[70, 420, 1.3], [740, 430, 1.1], [120, 560, 0.9], [690, 560, 1.2], [40, 300, 0.8], [770, 330, 0.9]].map(([x, y, k], i) => (
          <g key={i} className="lp-float" style={{ animationDelay: `${i * 0.7}s` }}><Boulder x={x} y={y} s={k} c={zone === 'antarctica' ? '#cfe6f2' : '#8f8a84'} /></g>
        ))}
        <g className="diorama__float">
          {art ? (
            <>
              {art.smoke && (
                <g className={`dio-fade ${art.restored && p >= 1 ? 'is-off' : ''}`}><SmokePuffs at={art.smoke} /></g>
              )}
              <image href={art.src} x={art.x} y={art.y} width={art.w} height={art.h} preserveAspectRatio="xMidYMid meet"
                className={`dio-fade ${art.restored && p >= 1 ? 'is-off' : ''}`} />
              {art.restored && (
                <image href={art.restored.src} x={art.restored.x} y={art.restored.y} width={art.restored.w} height={art.restored.h}
                  preserveAspectRatio="xMidYMid meet" className={`dio-fade ${p >= 1 ? '' : 'is-off'}`} />
              )}
            </>
          ) : (
          <Island zone={zone} p={p}>
            <g transform={`translate(${CX} ${CY + 12}) scale(${FS}) translate(${-CX} ${-CY - 12})`}>
              <Dressing zone={zone} p={p} />
              <Features zone={zone} p={p} s={state} />
              <Ruins zone={zone} p={p} />
              <Facility zone={zone} s={state} />
            </g>
          </Island>
          )}
        </g>
      </svg>

      <div className="diorama__float diorama__layer">
        {(() => {
          const left = stepsLeft(state, zone);
          const who = state.players.filter((x) => x.zone === zone);
          return (
            // Just the Ibas standing on the island (you included); the name and steps live in the banner and card.
            <button
              className={`dio-zone ${me.zone === zone ? 'is-here' : ''}`} onClick={onEnter}
              style={art?.pin ? { left: `${art.pin.left}%`, top: `${art.pin.top}%` } : undefined}
              aria-label={`${ZONES[zone].name}: ${left ? `${left} step${left > 1 ? 's' : ''} left` : 'region saved'}`}
            >
              <span className="dio-region__who">
                {who.map((x) => <img key={x.id} src={`/ibas/${x.iba}.png`} alt={x.id} className={x.downedAt ? 'is-down' : ''} />)}
              </span>
            </button>
          );
        })()}
      </div>
    </div>
  );
}

export const ZONE_ICON: Record<ZoneId, string> = Object.fromEntries(Object.entries(LOOK).map(([z, l]) => [z, l.icon])) as Record<ZoneId, string>;
