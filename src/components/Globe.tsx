import { useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import type { GameState, ZoneId } from '../game/types';
import { ZONES, ZONE_IDS } from '../data/content';
import { zoneProgress } from '../game/helpers';
import { mix, shade } from './lowpoly';

// A spinning low-poly Earth. Continents are simplified real outlines (lon, lat) projected
// orthographically; a lat/lon facet mesh rides on top so the sphere reads as low-poly as it turns.

type LL = [number, number];

const LAND: { zone: ZoneId | null; ll: LL[] }[] = [
  { zone: 'americas', ll: [[-168, 66], [-162, 70], [-150, 71], [-128, 70], [-115, 68], [-100, 68], [-90, 69], [-82, 72], [-75, 68], [-64, 60], [-56, 52], [-66, 45], [-70, 42], [-76, 38], [-76, 35], [-81, 31], [-80, 26], [-82, 25], [-84, 30], [-90, 29], [-97, 27], [-97, 22], [-94, 18], [-88, 21], [-87, 16], [-83, 10], [-79, 8], [-86, 12], [-92, 15], [-98, 16], [-105, 20], [-110, 24], [-112, 30], [-117, 33], [-121, 36], [-124, 40], [-124, 46], [-128, 50], [-134, 56], [-140, 60], [-148, 60], [-155, 58], [-160, 58], [-166, 60], [-165, 64]] },
  { zone: 'americas', ll: [[-80, 8], [-75, 11], [-70, 12], [-62, 10], [-55, 6], [-50, 1], [-45, -2], [-38, -5], [-35, -8], [-37, -12], [-39, -18], [-41, -22], [-45, -24], [-48, -27], [-52, -33], [-57, -37], [-62, -40], [-65, -45], [-68, -50], [-70, -54], [-74, -52], [-75, -46], [-73, -38], [-71, -30], [-70, -20], [-76, -14], [-80, -6], [-81, -2], [-78, 2]] },
  { zone: null, ll: [[-73, 78], [-60, 82], [-35, 83], [-20, 80], [-20, 72], [-25, 68], [-40, 64], [-45, 60], [-50, 62], [-54, 67], [-60, 72], [-70, 76]] },
  { zone: 'europe', ll: [[-10, 36], [-9, 43], [-2, 44], [-4, 48], [2, 51], [5, 53], [8, 55], [10, 57], [6, 58], [5, 62], [12, 66], [18, 70], [28, 71], [40, 68], [45, 62], [45, 56], [47, 50], [40, 46], [30, 46], [28, 44], [27, 41], [24, 38], [22, 37], [19, 40], [15, 38], [12, 44], [8, 44], [3, 43], [0, 39], [-5, 36]] },
  { zone: 'europe', ll: [[-5, 50], [1, 51], [1, 53], [-2, 56], [-3, 58], [-6, 58], [-5, 54], [-3, 53]] },
  { zone: 'africa', ll: [[-17, 21], [-16, 27], [-10, 30], [-6, 35], [2, 37], [10, 37], [11, 33], [20, 31], [25, 32], [32, 31], [34, 28], [38, 22], [43, 12], [51, 11], [48, 5], [40, -3], [40, -10], [36, -18], [35, -24], [32, -28], [28, -33], [20, -35], [18, -32], [15, -26], [12, -18], [13, -10], [12, -5], [9, 1], [9, 4], [4, 6], [-3, 5], [-8, 4], [-13, 8], [-17, 14]] },
  { zone: 'africa', ll: [[44, -12], [50, -15], [49, -24], [45, -25], [43, -20]] },
  { zone: 'asia', ll: [[40, 68], [60, 70], [70, 73], [80, 73], [100, 78], [110, 76], [130, 72], [140, 72], [160, 70], [170, 70], [180, 68], [178, 64], [165, 60], [160, 54], [156, 51], [150, 59], [140, 58], [136, 54], [140, 48], [136, 43], [130, 42], [128, 38], [126, 35], [122, 40], [118, 38], [122, 31], [120, 26], [115, 23], [109, 21], [106, 17], [109, 12], [104, 9], [100, 13], [100, 6], [103, 1], [98, 8], [98, 16], [94, 18], [92, 22], [88, 22], [85, 20], [80, 15], [78, 8], [73, 17], [72, 21], [66, 25], [57, 26], [56, 23], [59, 22], [53, 17], [45, 13], [42, 16], [38, 22], [34, 28], [35, 33], [36, 36], [30, 37], [27, 40], [30, 41], [40, 46], [47, 50], [45, 56], [45, 62]] },
  { zone: 'asia', ll: [[130, 31], [132, 34], [136, 35], [140, 36], [141, 40], [141, 45], [144, 43], [140, 41], [139, 38], [135, 33]] },
  { zone: 'oceania', ll: [[114, -22], [114, -30], [116, -35], [124, -34], [131, -31], [136, -35], [140, -38], [146, -39], [150, -37], [153, -32], [153, -25], [150, -22], [146, -19], [145, -15], [142, -11], [141, -17], [136, -12], [132, -11], [129, -15], [125, -14], [122, -18]] },
  { zone: 'oceania', ll: [[131, -1], [138, -2], [145, -5], [150, -10], [147, -8], [143, -9], [138, -8], [133, -4]] },
  { zone: 'oceania', ll: [[172, -34], [178, -38], [175, -41], [171, -45], [167, -46], [172, -41]] },
  { zone: 'antarctica', ll: [...Array.from({ length: 19 }, (_, i): LL => [-180 + i * 20, -66 - ((i * 7) % 6)]), [180, -90], [-180, -90]] },
];

/** Where each zone's problem marker floats, and which way to face when zooming in. */
const ANCHOR: Record<ZoneId, LL> = {
  americas: [-88, 24], europe: [12, 49], asia: [104, 33], africa: [20, 8], oceania: [138, -24], antarctica: [20, -76],
};

const HEALTHY: Record<ZoneId, string> = {
  americas: '#7cc456', europe: '#86c95a', asia: '#74c060', africa: '#b5d35a', oceania: '#4fae4f', antarctica: '#f2f9fd',
};

/** The barren starting look, after the reference globe: dry, cracked, littered. */
const BARREN: Record<ZoneId, string> = {
  americas: '#7cb84a', europe: '#e3aa3c', asia: '#9a9282', africa: '#e6aa48', oceania: '#7cb84a', antarctica: '#e4f0f6',
};

/** Subdivide a lon/lat outline with small deterministic wobbles so edges read as natural, not geometric. */
const roughen = (ll: LL[], amt = 1.6, rounds = 2): LL[] => {
  let pts = ll;
  for (let r = 0; r < rounds; r++) {
    pts = pts.flatMap((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1;
      const w = (((i * 53 + r * 29) % 11) / 11 - 0.5) * amt * 2;
      return [p, [(p[0] + q[0]) / 2 - (dy / len) * w, (p[1] + q[1]) / 2 + (dx / len) * w] as LL];
    });
  }
  return pts;
};

/** Damage patches painted onto the land (lon/lat). They green over as a zone recovers. */
const PATCHES: { zone: ZoneId; color: string; ll: LL[] }[] = ([
  { zone: 'americas', color: '#a8733f', ll: [[-126, 52], [-112, 54], [-104, 42], [-110, 30], [-121, 34]] },
  { zone: 'americas', color: '#9a6a3a', ll: [[-101, 49], [-89, 46], [-91, 36], [-103, 34]] },
  { zone: 'americas', color: '#a8733f', ll: [[-62, -4], [-40, -7], [-42, -22], [-57, -30], [-67, -18]] },
  { zone: 'americas', color: '#8f6236', ll: [[-71, -30], [-62, -38], [-67, -50], [-74, -45]] },
  { zone: 'asia', color: '#857f74', ll: [[94, 22], [124, 23], [129, 42], [108, 49], [91, 38]] },
  { zone: 'asia', color: '#6faa4a', ll: [[94, 9], [108, 7], [111, 22], [97, 24]] },
  { zone: 'africa', color: '#9a7048', ll: [[13, 9], [30, 9], [33, -4], [21, -11], [11, -2]] },
  { zone: 'oceania', color: '#8a5a34', ll: [[118, -20], [132, -15], [146, -23], [144, -34], [128, -32], [117, -28]] },
  { zone: 'antarctica', color: '#46535c', ll: [[8, -70], [42, -67], [52, -75], [18, -80]] },
] as { zone: ZoneId; color: string; ll: LL[] }[]).map((t) => ({ ...t, ll: roughen(t.ll) }));

/** A jittered lon/lat grid of "plates" for cracked earth (Europe and Africa). */
const CRACKS: { zone: ZoneId; quads: LL[][] }[] = ([
  ['europe', -12, 34, 9, 6],
  ['africa', -19, -36, 11, 11],
] as [ZoneId, number, number, number, number][]).map(([zone, lon0, lat0, nx, ny]) => {
  const step = 6.6;
  const v = (i: number, j: number): LL => [lon0 + i * step + (((i * 73 + j * 151) % 17) / 17 - 0.5) * 4.2, lat0 + j * step + (((i * 97 + j * 61) % 13) / 13 - 0.5) * 4.2];
  const quads: LL[][] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) quads.push(roughen([v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)], 0.5, 1));
  return { zone, quads };
});

const RAD = Math.PI / 180;
const LIGHT = (() => { const v = [-0.45, 0.6, 0.66]; const n = Math.hypot(...v); return v.map((x) => x / n); })();

function project([lon, lat]: LL, lon0: number, lat0: number) {
  const l = (lon - lon0) * RAD, p = lat * RAD, p0 = lat0 * RAD;
  const x = Math.cos(p) * Math.sin(l);
  const y = Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l);
  const z = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l);
  return { x, y, z };
}

/** Facet mesh: a coarse lat/lon grid split into triangles. */
const MESH: LL[][] = (() => {
  const tris: LL[][] = [];
  for (let lat = -90; lat < 90; lat += 18) {
    for (let lon = -180; lon < 180; lon += 18) {
      const a: LL = [lon, lat], b: LL = [lon + 18, lat], c: LL = [lon + 18, lat + 18], d: LL = [lon, lat + 18];
      tris.push([a, b, c], [a, c, d]);
    }
  }
  return tris;
})();

interface Props {
  state: GameState;
  meZone: ZoneId;
  onEnter: (zone: ZoneId | null) => void;
  /** Play the arrival pull-in (used right after "Launch to Earth"). */
  arriving?: boolean;
}

export function Globe({ state, meZone, onEnter, arriving = false }: Props) {
  const [rot, setRot] = useState<{ lon: number; lat: number }>({ lon: ANCHOR[meZone][0], lat: -4 });
  const [diving, setDiving] = useState<ZoneId | null>(null);
  const [hover, setHover] = useState(false);
  const spin = useRef(true);
  const drag = useRef<{ x: number; y: number; lon: number; lat: number; moved: boolean } | null>(null);
  const anim = useRef<number | null>(null);

  // Auto-spin, paused while dragging, hovering a marker, or diving in.
  useEffect(() => {
    let last = performance.now(), raf = 0;
    const loop = (t: number) => {
      const dt = Math.min(64, t - last); last = t;
      if (spin.current && !drag.current && !hover && !diving) setRot((r) => ({ ...r, lon: r.lon - dt * 0.008 }));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [hover, diving]);

  useEffect(() => () => { if (anim.current) cancelAnimationFrame(anim.current); }, []);

  const R = 300, C = 340;
  const P = (ll: LL) => {
    const q = project(ll, rot.lon, rot.lat);
    if (q.z < 0) { const n = Math.hypot(q.x, q.y) || 1; return { sx: C + (q.x / n) * R, sy: C - (q.y / n) * R, z: q.z }; }
    return { sx: C + q.x * R, sy: C - q.y * R, z: q.z };
  };

  const toPath = (ll: LL[]) => {
    const ps = ll.map(P);
    return ps.every((q) => q.z < 0) ? null : `M${ps.map((q) => `${q.sx.toFixed(1)} ${q.sy.toFixed(1)}`).join('L')}Z`;
  };
  const prog = (z: ZoneId) => zoneProgress(state.zones[z]);

  const texture = (zone: ZoneId | null) => {
    if (!zone) return null;
    const p = prog(zone);
    return (
      <>
        {PATCHES.filter((t) => t.zone === zone).map((t, k) => {
          const d = toPath(t.ll);
          return d && <path key={k} d={d} fill={mix(t.color, HEALTHY[zone], t.color === '#6faa4a' ? 0 : p)} />;
        })}
        {p < 0.98 && CRACKS.filter((c) => c.zone === zone).map((c) =>
          c.quads.map((q, k) => {
            const d = toPath(q);
            return d && <path key={`c${k}`} d={d} fill={k % 3 === 0 ? '#ffffff' : k % 3 === 1 ? '#000000' : 'none'} fillOpacity={0.05} stroke="#9a6224" strokeWidth={1.1} strokeLinejoin="round" opacity={1 - p} />;
          }),
        )}
      </>
    );
  };

  const land = LAND.map((c, i) => {
    const d = toPath(c.ll);
    if (!d) return null;
    const p = c.zone ? prog(c.zone) : 0;
    const top = c.zone ? mix(BARREN[c.zone], HEALTHY[c.zone], p) : '#e9f3f8';
    const icy = !c.zone || c.zone === 'antarctica';
    const cliff = icy ? '#8fbfd8' : mix('#8a5a34', '#4f7a34', p);
    return (
      <g key={i} className="globe__land" onClick={() => c.zone && dive(c.zone)}>
        {/* raised plateau: the cliff peeks out below the land, like a chunky low-poly model */}
        <path d={d} transform="translate(2.5 6)" fill={shade(cliff, -0.15)} />
        <path d={d} transform="translate(1.2 3)" fill={cliff} />
        <path d={d} fill={top} stroke={shade(top, -0.2)} strokeWidth={1.2} strokeLinejoin="round" />
        <clipPath id={`gl-c${i}`}><path d={d} /></clipPath>
        <g clipPath={`url(#gl-c${i})`}>{texture(c.zone)}</g>
      </g>
    );
  });

  const facets = MESH.map((t, i) => {
    const q = t.map((ll) => project(ll, rot.lon, rot.lat));
    if (q.every((v) => v.z <= 0.02)) return null;
    const n = [(q[0].x + q[1].x + q[2].x) / 3, (q[0].y + q[1].y + q[2].y) / 3, (q[0].z + q[1].z + q[2].z) / 3];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    const b = (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / len + ((i * 37) % 7 - 3) * 0.02;
    const ps = t.map(P);
    const alpha = Math.min(0.32, Math.abs(b - 0.55) * 0.5);
    return <polygon key={i} points={ps.map((v) => `${v.sx.toFixed(1)},${v.sy.toFixed(1)}`).join(' ')} fill={b > 0.55 ? '#ffffff' : '#06163a'} opacity={alpha} />;
  });

  /** Damage drawn where it happens; it fades as the zone heals. Ice and surviving forest stay. */
  const marks = useMemo(() => {
    type M = { zone: ZoneId | null; ll: LL; kind: string; s?: number };
    const list: M[] = [
      { zone: 'americas', ll: [-46, 38], kind: 'oil', s: 1.6 },
      { zone: 'americas', ll: [-89, 26], kind: 'oil', s: 0.7 },
      { zone: 'americas', ll: [-104, -22], kind: 'patch', s: 1.8 },
      { zone: 'americas', ll: [-92, -8], kind: 'patch', s: 1.2 },
      { zone: 'americas', ll: [-150, 30], kind: 'patch', s: 1.3 },
      { zone: 'americas', ll: [-92, -34], kind: 'tyre' },
      { zone: 'americas', ll: [-52, 24], kind: 'bottles' },
      { zone: 'americas', ll: [-30, 18], kind: 'bottles' },
      { zone: 'americas', ll: [-100, 42], kind: 'deadtree', s: 0.8 },
      { zone: 'asia', ll: [111, 36], kind: 'heap', s: 2.3 },
      { zone: 'asia', ll: [128, 30], kind: 'bottles' },
      { zone: 'europe', ll: [4, 48], kind: 'deadtree', s: 0.9 },
      { zone: 'europe', ll: [26, 56], kind: 'deadtree', s: 1 },
      { zone: 'africa', ll: [21, 6], kind: 'deadtree', s: 1.5 },
      { zone: 'oceania', ll: [130, -25], kind: 'stumps', s: 1.6 },
      { zone: 'oceania', ll: [140, -29], kind: 'logs', s: 1.4 },
      { zone: null, ll: [148, -19], kind: 'forest', s: 1.6 },
      { zone: null, ll: [142, -5], kind: 'forest', s: 0.8 },
      { zone: 'antarctica', ll: [30, -74], kind: 'melt', s: 1.6 },
    ];
    // Drifting ice and floes: permanent features of the poles and southern oceans.
    for (const [lon, lat, k] of [[-40, -62, 1.8], [-20, -60, 1.4], [0, -61, 1.6], [20, -60, 1.3], [40, -62, 1.9], [60, -60, 1.4], [80, -62, 1.6], [120, -61, 1.7], [160, -62, 1.5], [-160, -61, 1.4], [-120, -62, 1.7], [-80, -63, 1.9], [-20, 80, 1.1], [40, 79, 0.9], [100, 78, 1], [-140, 76, 1], [70, -32, 0.6], [55, -42, 0.5], [-20, -30, 0.5], [-10, -48, 0.6]] as [number, number, number][]) {
      list.push({ zone: null, ll: [lon, lat], kind: 'ice', s: k });
    }
    return list;
  }, []);

  const Cube = ({ x, y, s, c }: { x: number; y: number; s: number; c: string }) => (
    <g>
      <polygon points={`${x},${y - s} ${x + s},${y - s * 0.5} ${x},${y} ${x - s},${y - s * 0.5}`} fill={shade(c, 0.12)} />
      <polygon points={`${x - s},${y - s * 0.5} ${x},${y} ${x},${y + s * 0.9} ${x - s},${y + s * 0.4}`} fill={c} />
      <polygon points={`${x + s},${y - s * 0.5} ${x},${y} ${x},${y + s * 0.9} ${x + s},${y + s * 0.4}`} fill={shade(c, -0.18)} />
    </g>
  );

  const decor = marks.map((m, i) => {
    const q = project(m.ll, rot.lon, rot.lat);
    if (q.z < 0.1) return null;
    const p = m.zone ? zoneProgress(state.zones[m.zone]) : 0;
    const o = m.zone ? 1 - p : 1;
    if (o < 0.05) return null;
    const x = C + q.x * R, y = C - q.y * R, k = (0.55 + q.z * 0.85) * (m.s ?? 1);
    return (
      <g key={i} transform={`translate(${x} ${y}) scale(${k})`} opacity={o}>
        {m.kind === 'oil' && <><path d="M-30 -8 Q-14 -22 8 -14 Q32 -12 28 4 Q14 18 -8 12 Q-34 10 -30 -8 Z" fill="#17161c" /><path d="M-16 -8 Q-4 -14 8 -8" stroke="#4a4a5a" strokeWidth={2} fill="none" /></>}
        {m.kind === 'patch' && Array.from({ length: 16 }, (_, j) => {
          const dx = ((j * 41) % 64) - 32, dy = ((j * 29) % 36) - 18;
          return <Cube key={j} x={dx} y={dy} s={2.6 + (j % 3) * 0.8} c={['#c9cdd2', '#e9ecef', '#9aa3ad', '#7fd3ff', '#e07a5f'][j % 5]} />;
        })}
        {m.kind === 'tyre' && <><circle r={7} fill="none" stroke="#1d1f24" strokeWidth={4} /><circle r={3} fill="#2f5f8a" /></>}
        {m.kind === 'bottles' && [[-10, -2, '#e9ecef'], [2, 4, '#9be3ff'], [12, -5, '#e07a5f'], [-4, 8, '#ffffff']].map(([dx, dy, c], j) => <rect key={j} x={dx as number} y={dy as number} width={7} height={3.5} rx={1.5} fill={c as string} transform={`rotate(${j * 40 - 30} ${dx} ${dy})`} />)}
        {m.kind === 'heap' && (
          <>
            <polygon points="-34,12 -14,-14 2,-22 18,-16 36,12" fill="#77706a" />
            <polygon points="2,-22 18,-16 36,12 10,12" fill="#5f5852" />
            {Array.from({ length: 22 }, (_, j) => {
              const dx = ((j * 37) % 56) - 28, dy = ((j * 23) % 26) - 16 + Math.abs(dx) * 0.25;
              return <Cube key={j} x={dx} y={dy} s={2.2 + (j % 3) * 0.6} c={['#e07a5f', '#7fd3ff', '#f2c14e', '#c084fc', '#e9ecef', '#7bd389', '#ff8fa3', '#9aa3ad'][j % 8]} />;
            })}
            {[[-24, 8], [-2, -16], [12, 8], [28, 8], [8, -12], [-14, -4], [20, -4]].map(([dx, dy], j) => <ellipse key={`b${j}`} cx={dx} cy={dy} rx={5} ry={4} fill="#1d1f24" />)}
          </>
        )}
        {m.kind === 'deadtree' && <path d="M0 12 L0 -12 M0 -2 L-9 -12 M0 -6 L9 -16 M-9 -12 L-14 -15 M9 -16 L12 -21 M0 -12 L-3 -19" stroke="#4a3220" strokeWidth={2.6} strokeLinecap="round" fill="none" />}
        {m.kind === 'stumps' && [[-14, 0], [0, -7], [12, 2], [-4, 8], [16, -9]].map(([dx, dy], j) => <g key={j}><rect x={dx - 4} y={dy - 6} width={8} height={6} fill="#7a4f2c" /><ellipse cx={dx} cy={dy - 6} rx={4} ry={1.8} fill="#d9b07a" /></g>)}
        {m.kind === 'logs' && [[-8, 0], [4, 4]].map(([dx, dy], j) => <g key={j} transform={`rotate(${j ? -20 : 15} ${dx} ${dy})`}><rect x={dx - 10} y={dy - 2.5} width={20} height={5} rx={2.5} fill="#8a5a33" /><ellipse cx={dx + 10} cy={dy} rx={1.6} ry={2.5} fill="#d9b07a" /></g>)}
        {m.kind === 'forest' && [[-10, 4], [-2, -2], [7, 3], [14, -3]].map(([dx, dy], j) => <g key={j}><polygon points={`${dx},${dy - 15} ${dx - 6},${dy} ${dx},${dy}`} fill="#3f9e4f" /><polygon points={`${dx},${dy - 15} ${dx + 6},${dy} ${dx},${dy}`} fill="#2f7d3a" /></g>)}
        {m.kind === 'melt' && <><path d="M-26 -4 L-12 -12 L10 -10 L26 -2 L14 8 L-14 8 Z" fill="#3a444c" /><path d="M-12 -12 L10 -10 L4 -2 L-8 -4 Z" fill="#56636c" /></>}
        {m.kind === 'ice' && [[-6, 0], [6, 3], [0, -6]].map(([dx, dy], j) => <Cube key={j} x={dx} y={dy} s={4.5 - j} c={j === 1 ? '#bfe2f5' : '#f4fbff'} />)}
      </g>
    );
  });

  const dive = (zone: ZoneId) => {
    if (diving || drag.current?.moved) return;
    setDiving(zone);
    spin.current = false;
    const [tlon, tlat] = ANCHOR[zone];
    const from = { ...rot };
    const dl = ((tlon - from.lon + 540) % 360) - 180;
    const to = { lon: from.lon + dl, lat: Math.max(-35, Math.min(35, tlat)) };
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3);
      setRot({ lon: from.lon + (to.lon - from.lon) * e, lat: from.lat + (to.lat - from.lat) * e });
      if (k < 1) anim.current = requestAnimationFrame(step);
      else setTimeout(() => onEnter(zone), 650);
    };
    anim.current = requestAnimationFrame(step);
  };

  const onDown = (e: RPE) => { drag.current = { x: e.clientX, y: e.clientY, lon: rot.lon, lat: rot.lat, moved: false }; };
  const onMove = (e: RPE) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    setRot({ lon: d.lon - dx * 0.35, lat: Math.max(-40, Math.min(40, d.lat + dy * 0.25)) });
  };
  const onUp = () => { setTimeout(() => { drag.current = null; }, 0); };

  return (
    <div className={`globe ${diving ? 'is-diving' : ''} ${arriving ? 'is-arriving' : ''}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}>
      <div className="globe__stage">
        <svg viewBox="0 0 680 680" className="globe__svg" aria-label="Spinning Earth">
          <defs>
            <radialGradient id="gl-sea" cx="38%" cy="32%" r="75%">
              <stop offset="0%" stopColor="#3f8fc0" />
              <stop offset="70%" stopColor="#285f94" />
              <stop offset="100%" stopColor="#173f78" />
            </radialGradient>
            <radialGradient id="gl-glow" cx="50%" cy="50%" r="50%">
              <stop offset="84%" stopColor="#7ff0ff" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#7ff0ff" stopOpacity={0} />
            </radialGradient>
            <radialGradient id="gl-shade" cx="32%" cy="28%" r="80%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity={0.16} />
              <stop offset="55%" stopColor="#ffffff" stopOpacity={0} />
              <stop offset="100%" stopColor="#020a24" stopOpacity={0.5} />
            </radialGradient>
            <clipPath id="gl-clip"><circle cx={C} cy={C} r={R} /></clipPath>
          </defs>
          <circle cx={C} cy={C} r={R + 30} fill="url(#gl-glow)" />
          <circle cx={C} cy={C} r={R} fill="url(#gl-sea)" />
          <g clipPath="url(#gl-clip)">
            {land}
            {decor}
            {facets}
          </g>
          <circle cx={C} cy={C} r={R} fill="url(#gl-shade)" pointerEvents="none" />
          <circle cx={C} cy={C} r={R} fill="none" stroke="#bfeaff" strokeOpacity={0.4} strokeWidth={2} />
          <g className="lp-drift">
            {[[150, 150, 1.2], [600, 330, 1.3], [62, 380, 0.9], [560, 190, 0.8], [140, 600, 1.1], [590, 560, 0.85]].map(([x, y, k], i) => (
              <Puff key={i} x={x} y={y} s={k} />
            ))}
          </g>
        </svg>

        {ZONE_IDS.map((z) => {
          const q = project(ANCHOR[z], rot.lon, rot.lat);
          if (q.z < 0.18) return null;
          const inc = state.incidents.active[z];
          const critical = state.world.pressure[z] >= 100;
          const open = state.zones[z].tasks.some((t) => t.contributed < t.required);
          const level = inc ? 'incident' : critical ? 'critical' : open ? 'problem' : 'healthy';
          const why = inc ? inc.label : critical ? 'Environmental pressure is critical' : open ? ZONES[z].crisis : 'Restored for now';
          return (
            <button
              key={z}
              className={`globe__mark globe__mark--${level} ${z === meZone ? 'is-here' : ''}`}
              style={{ left: `${((C + q.x * R) / 680) * 100}%`, top: `${((C - q.y * R) / 680) * 100}%`, opacity: Math.min(1, (q.z - 0.18) * 4), transform: `translate(-50%, -100%) scale(${0.7 + q.z * 0.35})` }}
              onClick={() => dive(z)}
              onPointerEnter={() => setHover(true)}
              onPointerLeave={() => setHover(false)}
              title={`${ZONES[z].name}: ${why}`}
            >
              <span className="globe__bang">{level === 'healthy' ? '🌿' : '!'}</span>
              <span className="globe__tag"><b>{ZONES[z].name}</b><small>{why}</small></span>
            </button>
          );
        })}
      </div>
      <div className="globe__ui">
        <p>Drag to spin · tap a <b>!</b> or a continent to zoom in</p>
        <button className="btn btn--gold btn--sm" onClick={() => onEnter(null)}>Open full map</button>
      </div>
    </div>
  );
}

/** A puffy low-poly cloud: a few faceted lumps, lit from the upper left. */
function Puff({ x, y, s }: { x: number; y: number; s: number }) {
  const lump = (cx: number, cy: number, r: number, k: number) => {
    const pts = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2 + k;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.86] as [number, number];
    });
    return pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const lit = Math.cos((i / 7) * Math.PI * 2 + k + 2.4);
      return <polygon key={i} points={`${cx},${cy} ${p[0]},${p[1]} ${q[0]},${q[1]}`} fill={shade('#f3efe8', lit * 0.08 - 0.02)} />;
    });
  };
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx={4} cy={26} rx={40} ry={8} fill="#000" opacity={0.12} />
      {lump(-22, 8, 20, 0.3)}
      {lump(18, 6, 22, 1.1)}
      {lump(-2, -10, 26, 0.7)}
      {lump(0, 12, 22, 2)}
    </g>
  );
}
