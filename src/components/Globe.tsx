import { useEffect, useRef, useState, type PointerEvent as RPE } from 'react';
import type { GameState, ZoneId } from '../game/types';
import { ZONES, ZONE_IDS } from '../data/content';
import { regionProgress, stepsLeft } from '../game/store';
import { Acacia, Boat, Box, Elephant, Excavator, Iceberg, LogTruck, Pagoda, Penguin, Pine, Rock, Smoke, Stump, Trash, WaterTower, Whale, mix, shade } from './lowpoly';

// A spinning low-poly Earth. Continents are simplified real outlines (lon, lat) projected
// orthographically; a lat/lon facet mesh rides on top so the sphere reads as low-poly as it turns.

type LL = [number, number];

type Look = 'na' | 'sa' | 'ice' | 'eu' | 'af' | 'as' | 'au' | 'an';
const LAND: { zone: ZoneId | null; look?: Look; ll: LL[] }[] = [
  { zone: 'americas', ll: [[-168, 66], [-162, 70], [-150, 71], [-128, 70], [-115, 68], [-100, 68], [-90, 69], [-82, 72], [-75, 68], [-64, 60], [-56, 52], [-66, 45], [-70, 42], [-76, 38], [-76, 35], [-81, 31], [-80, 26], [-82, 25], [-84, 30], [-90, 29], [-97, 27], [-97, 22], [-94, 18], [-88, 21], [-87, 16], [-83, 10], [-79, 8], [-86, 12], [-92, 15], [-98, 16], [-105, 20], [-110, 24], [-112, 30], [-117, 33], [-121, 36], [-124, 40], [-124, 46], [-128, 50], [-134, 56], [-140, 60], [-148, 60], [-155, 58], [-160, 58], [-166, 60], [-165, 64]] },
  { zone: 'americas', look: 'sa', ll: [[-80, 8], [-75, 11], [-70, 12], [-62, 10], [-55, 6], [-50, 1], [-45, -2], [-38, -5], [-35, -8], [-37, -12], [-39, -18], [-41, -22], [-45, -24], [-48, -27], [-52, -33], [-57, -37], [-62, -40], [-65, -45], [-68, -50], [-70, -54], [-74, -52], [-75, -46], [-73, -38], [-71, -30], [-70, -20], [-76, -14], [-80, -6], [-81, -2], [-78, 2]] },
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

const LOOK_OF = (c: (typeof LAND)[number]): Look =>
  c.look ?? (c.zone === null ? 'ice' : ({ americas: 'na', europe: 'eu', africa: 'af', asia: 'as', oceania: 'au', antarctica: 'an' } as const)[c.zone]);

/** Where each zone's problem marker floats, and which way to face when zooming in. */
const ANCHOR: Record<ZoneId, LL> = {
  americas: [-88, 24], europe: [12, 49], asia: [104, 33], africa: [20, 8], oceania: [138, -24], antarctica: [20, -76],
};

/** Each continent's ground: the damaged starting look, and what it greens to as the region recovers. */
const GROUND: Record<Look, { from: string; to: string; cliff: string }> = {
  na: { from: '#86c24e', to: '#7cc456', cliff: '#a8683a' },
  sa: { from: '#5fae46', to: '#4fae4f', cliff: '#a8683a' },
  eu: { from: '#9cc457', to: '#86c95a', cliff: '#a8683a' },
  af: { from: '#e8b45c', to: '#b5d35a', cliff: '#b06a36' },
  as: { from: '#8cbd55', to: '#74c060', cliff: '#a8683a' },
  au: { from: '#e49a4c', to: '#7fbf55', cliff: '#a85f32' },
  an: { from: '#f2f9fd', to: '#f2f9fd', cliff: '#9cc9e2' },
  ice: { from: '#eef6fb', to: '#eef6fb', cliff: '#a9d2e8' },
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

/**
 * Painted ground on each continent (lon/lat): cleared forest, cracked and burnt land, city and landfill,
 * meltwater. Damage greens over as its region recovers; `keep` patches (rivers, surviving forest) stay.
 */
const PATCHES: { look: Look; zone: ZoneId; color: string; keep?: boolean; ll: LL[] }[] = ([
  { look: 'na', zone: 'americas', color: '#c08a4e', ll: [[-124, 52], [-112, 54], [-106, 44], [-110, 32], [-120, 36]] },
  { look: 'na', zone: 'americas', color: '#9a958c', ll: [[-94, 45], [-79, 45], [-77, 37], [-92, 35]] },
  { look: 'sa', zone: 'americas', color: '#b87a44', ll: [[-58, -8], [-40, -8], [-42, -22], [-55, -28], [-63, -18]] },
  { look: 'sa', zone: 'americas', color: '#c08a4e', ll: [[-70, -30], [-62, -38], [-67, -48], [-73, -44]] },
  { look: 'sa', zone: 'americas', color: '#3fa9e0', keep: true, ll: [[-74, -2], [-62, -1], [-50, 0], [-50, -2.5], [-62, -3.5], [-74, -4.5]] },
  { look: 'eu', zone: 'europe', color: '#d9a55a', ll: [[-8, 43], [3, 45], [18, 45], [24, 39], [10, 37], [-6, 37]] },
  { look: 'af', zone: 'africa', color: '#c98a45', ll: [[8, 12], [30, 12], [34, -6], [20, -16], [8, -2]] },
  { look: 'af', zone: 'africa', color: '#8fbf4f', keep: true, ll: [[14, 4], [24, 5], [25, -3], [15, -4]] },
  { look: 'as', zone: 'asia', color: '#9a958c', ll: [[96, 26], [124, 24], [128, 40], [106, 46], [92, 36]] },
  { look: 'as', zone: 'asia', color: '#a39a86', ll: [[94, 9], [108, 7], [111, 22], [97, 24]] },
  { look: 'as', zone: 'asia', color: '#a39a86', ll: [[55, 32], [78, 30], [84, 44], [66, 50], [52, 42]] },
  { look: 'au', zone: 'oceania', color: '#7a4428', ll: [[118, -20], [134, -15], [144, -24], [141, -33], [128, -32], [117, -28]] },
  { look: 'au', zone: 'oceania', color: '#6faa4a', keep: true, ll: [[147, -19], [153, -26], [150, -36], [145, -31]] },
  { look: 'an', zone: 'antarctica', color: '#3fa9e0', ll: [[8, -70], [42, -67], [52, -75], [18, -80]] },
  { look: 'an', zone: 'antarctica', color: '#3fa9e0', ll: [[-62, -72], [-30, -70], [-35, -78], [-62, -79]] },
] as { look: Look; zone: ZoneId; color: string; keep?: boolean; ll: LL[] }[]).map((t) => ({ ...t, ll: roughen(t.ll) }));

/** A jittered lon/lat grid of "plates" for cracked earth (Europe, Africa and Australia). */
const CRACKS: { look: Look; zone: ZoneId; quads: LL[][] }[] = ([
  ['eu', 'europe', -9, 37, 4, 2],
  ['af', 'africa', -19, -36, 11, 11],
  ['au', 'oceania', 114, -38, 6, 4],
] as [Look, ZoneId, number, number, number, number][]).map(([look, zone, lon0, lat0, nx, ny]) => {
  const step = 6.6;
  const v = (i: number, j: number): LL => [lon0 + i * step + (((i * 73 + j * 151) % 17) / 17 - 0.5) * 4.2, lat0 + j * step + (((i * 97 + j * 61) % 13) / 13 - 0.5) * 4.2];
  const quads: LL[][] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) quads.push(roughen([v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)], 0.5, 1));
  return { look, zone, quads };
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
  onEnter: (zone: ZoneId) => void;
  /** Play the arrival pull-in (used right after "Launch to Earth"). */
  arriving?: boolean;
  /** Called late in a dive, when the camera reaches the clouds (the hub plays the cloud fly-through). */
  onClouds?: () => void;
  /** Returning from a zone: start zoomed in on it and pull back out to the whole planet. */
  returnFrom?: ZoneId | null;
}

/** How far the camera travels in during a dive. */
const ZMAX = 8;
const DIVE_MS = 1500, RETURN_MS = 1400;
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeIn = (k: number) => k * k * k;
const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);

export function Globe({ state, meZone, onEnter, arriving = false, onClouds, returnFrom = null }: Props) {
  const [rot, setRot] = useState<{ lon: number; lat: number }>(() =>
    returnFrom ? { lon: ANCHOR[returnFrom][0], lat: Math.max(-35, Math.min(35, ANCHOR[returnFrom][1])) } : { lon: ANCHOR[meZone][0], lat: -4 });
  // The camera: how far we've flown in, and toward which zone.
  const [zoom, setZoom] = useState(returnFrom ? ZMAX : 1);
  const [camTarget, setCamTarget] = useState<ZoneId | null>(returnFrom);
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
      if (spin.current && !drag.current && !hover && !diving && !camTarget) setRot((r) => ({ ...r, lon: r.lon - dt * 0.008 }));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [hover, diving, camTarget]);

  useEffect(() => () => { if (anim.current) cancelAnimationFrame(anim.current); }, []);

  useEffect(() => {
    if (!returnFrom) return;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / RETURN_MS);
      setZoom(1 + (ZMAX - 1) * (1 - easeOut(k)));
      if (k < 1) anim.current = requestAnimationFrame(step);
      else setCamTarget(null);
    };
    anim.current = requestAnimationFrame(step);
  }, [returnFrom]);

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
  const prog = (z: ZoneId) => regionProgress(state, z);

  /** Where a point's cliff foot sits: pulled toward the core and dropped a little, so every continent reads as a thick slab. */
  const DEPTH = 0.042, DROP = 12;
  const Pb = (ll: LL) => {
    const q = project(ll, rot.lon, rot.lat);
    return { sx: C + q.x * R * (1 - DEPTH), sy: C - q.y * R * (1 - DEPTH) + DROP * Math.max(0, q.z), z: q.z };
  };

  const texture = (look: Look) => (
    <>
      {PATCHES.filter((t) => t.look === look).map((t, k) => {
        const d = toPath(t.ll);
        if (!d) return null;
        const p = prog(t.zone);
        return <path key={k} d={d} fill={t.keep ? t.color : mix(t.color, GROUND[look].to, p)} />;
      })}
      {CRACKS.filter((c) => c.look === look).map((c) => {
        const p = prog(c.zone);
        if (p >= 0.98) return null;
        return c.quads.map((q, k) => {
          const d = toPath(q);
          return d && <path key={`c${k}`} d={d} fill={k % 3 === 0 ? '#ffffff' : k % 3 === 1 ? '#000000' : 'none'} fillOpacity={0.06} stroke="#8a5420" strokeWidth={1.2} strokeLinejoin="round" opacity={1 - p} />;
        });
      })}
    </>
  );

  const land = LAND.map((c, i) => {
    const d = toPath(c.ll);
    if (!d) return null;
    const look = LOOK_OF(c);
    const p = c.zone ? prog(c.zone) : 0;
    const g = GROUND[look];
    const top = mix(g.from, g.to, p);
    // Chunky rock walls: one faceted quad per edge, from the rim down to the cliff foot. The top covers the far ones.
    const walls = c.ll.map((a, k) => {
      const b = c.ll[(k + 1) % c.ll.length];
      const ta = P(a), tb = P(b);
      if (ta.z < 0 && tb.z < 0) return null;
      const ba = Pb(a), bb = Pb(b);
      const tone = shade(g.cliff, (k % 3) * 0.06 - 0.08 - (tb.sx < ta.sx ? 0.1 : 0));
      return <polygon key={k} points={`${ta.sx.toFixed(1)},${ta.sy.toFixed(1)} ${tb.sx.toFixed(1)},${tb.sy.toFixed(1)} ${bb.sx.toFixed(1)},${bb.sy.toFixed(1)} ${ba.sx.toFixed(1)},${ba.sy.toFixed(1)}`} fill={tone} stroke={tone} strokeWidth={0.6} strokeLinejoin="round" />;
    });
    return (
      <g key={i} className="globe__land" onClick={() => c.zone && dive(c.zone)}>
        {walls}
        <path d={d} fill={top} stroke={shade(top, -0.22)} strokeWidth={1.4} strokeLinejoin="round" />
        <clipPath id={`gl-c${i}`}><path d={d} /></clipPath>
        <g clipPath={`url(#gl-c${i})`}>
          {texture(look)}
          {/* a lit grassy lip along the rim */}
          <path d={d} fill="none" stroke={shade(top, 0.25)} strokeWidth={3} opacity={0.5} />
        </g>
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

  /** Each continent's scene, drawn where it really is. Painted back to front; props near the rim lean with the curve. */
  const decor = WORLD.map((m, i) => ({ m, i, q: project(m.ll, rot.lon, rot.lat) }))
    .filter(({ q }) => q.z > 0.06)
    .sort((a, b) => a.q.z - b.q.z || a.q.y - b.q.y)
    .map(({ m, i, q }) => {
      const p = m.zone ? prog(m.zone) : 0;
      // Damage fades away as its region recovers; the land's own life stays.
      const o = (m.damage ? 1 - p : 1) * Math.min(1, (q.z - 0.06) * 5);
      if (o < 0.04) return null;
      const x = C + q.x * R, y = C - q.y * R;
      const k = (0.42 + q.z * 0.62) * (m.s ?? 1) * PROP_SCALE;
      const lean = (Math.atan2(q.x, q.y) * 180 / Math.PI) * (1 - q.z) * 0.85;
      return (
        <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${lean.toFixed(1)}) scale(${k.toFixed(3)})`} opacity={o}>
          {drawProp(m.kind, i)}
        </g>
      );
    });

  const dive = (zone: ZoneId) => {
    if (diving || camTarget || drag.current?.moved) return;
    setDiving(zone);
    setCamTarget(zone);
    spin.current = false;
    const [tlon, tlat] = ANCHOR[zone];
    const from = { ...rot };
    const dl = ((tlon - from.lon + 540) % 360) - 180;
    const to = { lon: from.lon + dl, lat: Math.max(-35, Math.min(35, tlat)) };
    const t0 = performance.now();
    let clouds = false;
    // One continuous camera move: turn the planet to face the zone while leaning in,
    // then accelerate down toward it. The hub's clouds cover the hand-off to the island.
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / DIVE_MS);
      const turn = easeInOut(Math.min(1, k / 0.5));
      setRot({ lon: from.lon + (to.lon - from.lon) * turn, lat: from.lat + (to.lat - from.lat) * turn });
      setZoom(k < 0.5 ? 1 + 0.35 * easeInOut(k / 0.5) : 1.35 + (ZMAX - 1.35) * easeIn((k - 0.5) / 0.5));
      if (k >= 0.66 && !clouds) { clouds = true; onClouds?.(); }
      if (k < 1) anim.current = requestAnimationFrame(step);
      else onEnter(zone);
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

  const cam = (() => {
    if (!camTarget || zoom <= 1.001) return undefined;
    const q = project(ANCHOR[camTarget], rot.lon, rot.lat);
    const ox = ((C + q.x * R) / 680) * 100, oy = ((C - q.y * R) / 680) * 100;
    const p = Math.min(1, (zoom - 1) / (ZMAX - 1) * 2.2);
    const blur = Math.max(0, Math.min(3, (zoom - 2.6) * 0.55));
    return {
      transformOrigin: `${ox}% ${oy}%`,
      transform: `translate(${(50 - ox) * p}%, ${(50 - oy) * p}%) scale(${zoom})`,
      filter: blur ? `blur(${blur.toFixed(2)}px)` : undefined,
    };
  })();
  const warp = camTarget ? Math.max(0, Math.min(0.8, (zoom - 1.6) / 4)) : 0;

  return (
    <div className={`globe ${diving ? 'is-diving' : ''} ${arriving ? 'is-arriving' : ''} ${zoom > 1.02 ? 'is-zooming' : ''}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}>
      {warp > 0 && <div className="globe__warp" style={{ opacity: warp, transform: `scale(${1 + warp * 0.6})` }} aria-hidden />}
      <div className="globe__stage">
       <div className="globe__cam" style={cam}>
        <svg viewBox="0 0 680 680" className="globe__svg" aria-label="Spinning Earth">
          <defs>
            <radialGradient id="gl-sea" cx="38%" cy="32%" r="75%">
              <stop offset="0%" stopColor="#5cc8f0" />
              <stop offset="60%" stopColor="#2f93d6" />
              <stop offset="100%" stopColor="#1c63ad" />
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
          // A zone is marked until every mini-game and task is done; then it shows a tick.
          const left = stepsLeft(state, z);
          const inc = state.incidents.active[z];
          const level = left === 0 ? 'healthy' : inc ? 'incident' : 'problem';
          const why = left === 0 ? 'Region saved' : `${left} step${left > 1 ? 's' : ''} left`;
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
              <span className="globe__bang">{left === 0 ? '✓' : '!'}</span>
              <span className="globe__tag"><b>{ZONES[z].name}</b><small>{why}</small></span>
            </button>
          );
        })}
       </div>
      </div>
      <div className="globe__ui">
        <p>Drag to spin · tap a <b>!</b> to zoom in</p>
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

// ---------------------------------------------------------------- the world's scenes

type Kind =
  | 'tree' | 'forest' | 'pine' | 'acacia' | 'deadtree' | 'burnt' | 'stumps' | 'logtruck' | 'rocks'
  | 'city' | 'skyline' | 'house' | 'factory' | 'smoke' | 'statue' | 'pipe' | 'sewage' | 'oil' | 'trash' | 'boat'
  | 'eiffel' | 'thermometer' | 'pagoda' | 'watertower' | 'elephant' | 'heap' | 'excavator' | 'containers'
  | 'iceberg' | 'polarbear' | 'penguins' | 'ice' | 'whale';
/** One prop in the world. `damage` props fade as their region recovers. */
type Prop = { ll: LL; kind: Kind; s?: number; zone?: ZoneId; damage?: boolean };
/** Props are chunky miniatures, big against the continents, as in the reference world. */
const PROP_SCALE = 1.5;

const AM = 'americas' as const, EU = 'europe' as const, AF = 'africa' as const, AS = 'asia' as const, OC = 'oceania' as const, AN = 'antarctica' as const;
const dmg = (zone: ZoneId, kind: Kind, ll: LL, s?: number): Prop => ({ zone, kind, ll, s, damage: true });
const put = (zone: ZoneId | undefined, kind: Kind, ll: LL, s?: number): Prop => ({ zone, kind, ll, s });

const WORLD: Prop[] = [
  // North America: city, smoking industry, a wastewater outlet into the sea, boats and floating rubbish.
  put(AM, 'pine', [-150, 64]), put(AM, 'pine', [-140, 61]), put(AM, 'pine', [-96, 63]), put(AM, 'tree', [-122, 57]), put(AM, 'tree', [-110, 61]),
  put(AM, 'tree', [-101, 56]), put(AM, 'tree', [-130, 51]), put(AM, 'tree', [-87, 50]), put(AM, 'tree', [-70, 47]),
  dmg(AM, 'deadtree', [-115, 41]), dmg(AM, 'deadtree', [-106, 35]),
  put(AM, 'factory', [-99, 45], 1.1), dmg(AM, 'smoke', [-99, 45], 1.1), put(AM, 'factory', [-84, 38]), dmg(AM, 'smoke', [-84, 38]),
  put(AM, 'city', [-91, 41], 1.15), put(AM, 'city', [-80, 44], 0.9), put(AM, 'statue', [-73.5, 41.2], 0.95),
  put(AM, 'pipe', [-77, 35]), dmg(AM, 'sewage', [-77, 35]),
  dmg(AM, 'oil', [-89, 26], 0.8), put(undefined, 'boat', [-66, 34]), dmg(AM, 'trash', [-70, 31]), dmg(AM, 'trash', [-62, 38]), dmg(AM, 'trash', [-58, 29]),
  // South America: dense rainforest beside cleared, stump-filled land and a logging truck.
  put(AM, 'forest', [-64, -2], 1.1), put(AM, 'forest', [-56, -5]), put(AM, 'forest', [-69, -8]), put(AM, 'forest', [-60, 4]), put(AM, 'forest', [-73, 0]),
  dmg(AM, 'stumps', [-50, -12]), dmg(AM, 'stumps', [-56, -19]), dmg(AM, 'stumps', [-46, -20]), dmg(AM, 'logtruck', [-52, -15], 1.1),
  dmg(AM, 'deadtree', [-58, -24]), put(AM, 'tree', [-65, -28]), put(AM, 'tree', [-63, -36]),
  // Europe: a small city, the Eiffel Tower, a smoking factory, a heatwave thermometer, cracked dry ground.
  put(EU, 'eiffel', [2.3, 47.5], 1.15), put(EU, 'house', [7, 50]), put(EU, 'house', [-4, 40]), put(EU, 'house', [14, 46]), put(EU, 'house', [-2, 53], 0.8),
  put(EU, 'factory', [17, 52]), dmg(EU, 'smoke', [17, 52]), dmg(EU, 'thermometer', [25, 49], 1.05),
  dmg(EU, 'deadtree', [4, 43]), dmg(EU, 'deadtree', [19, 42]), put(EU, 'tree', [10, 57]), put(EU, 'tree', [26, 57]), put(EU, 'pine', [15, 63]), put(EU, 'pine', [26, 64]),
  // Africa: cracked orange earth, a water tower, an elephant, sparse acacias and bare trees.
  put(AF, 'watertower', [6, 16], 1.3), put(AF, 'elephant', [24, 2], 1.3),
  put(AF, 'acacia', [30, 12]), put(AF, 'acacia', [16, -14]), put(AF, 'acacia', [28, -22]), put(AF, 'acacia', [-8, 12]), put(AF, 'acacia', [38, 0]), put(AF, 'tree', [18, 0]),
  dmg(AF, 'deadtree', [14, 24]), dmg(AF, 'deadtree', [30, 24]), dmg(AF, 'deadtree', [22, -27]), dmg(AF, 'deadtree', [0, 20]),
  put(AF, 'rocks', [36, -8]), put(AF, 'rocks', [8, -6]),
  // Asia: dense cities and industry, with landfills and rubbish spread across the land; no trees left.
  put(AS, 'skyline', [118, 31], 1.15), put(AS, 'skyline', [84, 24], 0.95), put(AS, 'skyline', [134, 47], 0.85), put(AS, 'skyline', [72, 21], 0.95),
  put(AS, 'city', [77, 25], 0.85), put(AS, 'city', [60, 44]), put(AS, 'city', [96, 52], 0.9), put(AS, 'city', [140, 54], 0.9), put(AS, 'city', [103, 12], 0.8),
  put(AS, 'factory', [112, 45]), dmg(AS, 'smoke', [112, 45]), put(AS, 'factory', [84, 46]), dmg(AS, 'smoke', [84, 46]), put(AS, 'factory', [70, 56], 0.9), dmg(AS, 'smoke', [70, 56], 0.9),
  dmg(AS, 'heap', [102, 36], 1.4), put(AS, 'excavator', [109, 33], 1.1), dmg(AS, 'heap', [90, 38], 1.15), dmg(AS, 'heap', [126, 22], 1.0),
  dmg(AS, 'heap', [70, 35], 1.0), dmg(AS, 'heap', [112, 58], 0.9), dmg(AS, 'heap', [150, 63], 0.85), put(AS, 'excavator', [76, 33], 0.9),
  dmg(AS, 'containers', [95, 30]), dmg(AS, 'containers', [120, 46]), dmg(AS, 'containers', [75, 40]), dmg(AS, 'containers', [132, 33], 0.9),
  dmg(AS, 'trash', [96, 21]), dmg(AS, 'trash', [115, 40]), dmg(AS, 'trash', [80, 31]), dmg(AS, 'trash', [130, 36]), dmg(AS, 'trash', [64, 50]),
  dmg(AS, 'trash', [90, 55]), dmg(AS, 'trash', [105, 15]), dmg(AS, 'trash', [56, 38]), put(AS, 'pagoda', [138, 37], 0.8),
  // Australia: burnt and dead trees on orange cracked ground, a surviving green east coast, rocks.
  dmg(OC, 'burnt', [128, -22]), dmg(OC, 'burnt', [136, -27]), dmg(OC, 'burnt', [123, -27]), dmg(OC, 'burnt', [132, -18]),
  put(OC, 'tree', [149, -28]), put(OC, 'tree', [148, -22]), put(OC, 'tree', [151, -33]), put(OC, 'acacia', [118, -25]), put(OC, 'acacia', [140, -17]),
  put(OC, 'rocks', [131, -25], 1.1), put(OC, 'pine', [174, -40]), put(OC, 'tree', [141, -5]),
  // Antarctica: faceted icebergs, a polar bear on the ice, penguins, open meltwater.
  put(AN, 'iceberg', [0, -75], 1.3), put(AN, 'iceberg', [60, -73]), put(AN, 'iceberg', [120, -75], 1.2), put(AN, 'iceberg', [-60, -75]),
  put(AN, 'iceberg', [-120, -73], 1.2), put(AN, 'iceberg', [170, -76]), put(AN, 'polarbear', [22, -73], 1.25),
  put(AN, 'penguins', [45, -70]), put(AN, 'penguins', [-25, -72]), put(AN, 'penguins', [95, -70]), put(AN, 'penguins', [-100, -71]),
  // The open ocean: whales and drifting ice.
  put(undefined, 'whale', [-30, -22]), put(undefined, 'whale', [-140, -30]), put(undefined, 'whale', [80, -28]),
  ...([[-40, -62, 1.8], [-20, -60, 1.4], [0, -61, 1.6], [20, -60, 1.3], [40, -62, 1.9], [60, -60, 1.4], [80, -62, 1.6], [120, -61, 1.7], [160, -62, 1.5], [-160, -61, 1.4], [-120, -62, 1.7], [-80, -63, 1.9], [-20, 80, 1.1], [40, 79, 0.9], [100, 78, 1], [-140, 76, 1]] as [number, number, number][])
    .map(([lon, lat, k]) => put(undefined, 'ice', [lon, lat], k * 0.8)),
];

/** A faceted cube: the building block of ice floes, rubbish and containers. */
const Cube = ({ x, y, s, c }: { x: number; y: number; s: number; c: string }) => (
  <g>
    <polygon points={`${x},${y - s} ${x + s},${y - s * 0.5} ${x},${y} ${x - s},${y - s * 0.5}`} fill={shade(c, 0.12)} />
    <polygon points={`${x - s},${y - s * 0.5} ${x},${y} ${x},${y + s * 0.9} ${x - s},${y + s * 0.4}`} fill={c} />
    <polygon points={`${x + s},${y - s * 0.5} ${x},${y} ${x},${y + s * 0.9} ${x + s},${y + s * 0.4}`} fill={shade(c, -0.18)} />
  </g>
);

/** A chunky low-poly tree with a rounded, faceted canopy, like the reference. */
const RoundTree = ({ x = 0, y = 0, s = 1, c = '#5fb04a' }: { x?: number; y?: number; s?: number; c?: string }) => {
  const r = 13 * s, cy = y - 24 * s;
  const ring = Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2 - Math.PI / 2; return [x + Math.cos(a) * r, cy + Math.sin(a) * r * 0.92] as [number, number]; });
  return (
    <g>
      <ellipse cx={x + 3 * s} cy={y} rx={11 * s} ry={3 * s} fill="#1a1208" opacity={0.18} />
      <polygon points={`${x - 2.6 * s},${y} ${x - 1.8 * s},${y - 14 * s} ${x + 1.8 * s},${y - 14 * s} ${x + 2.6 * s},${y}`} fill="#7a4f2c" />
      {ring.map((p, i) => {
        const q = ring[(i + 1) % ring.length];
        const lit = Math.cos((i / 7) * Math.PI * 2 + 2.3);
        return <polygon key={i} points={`${x},${cy} ${p[0].toFixed(1)},${p[1].toFixed(1)} ${q[0].toFixed(1)},${q[1].toFixed(1)}`} fill={shade(c, lit * 0.18 - 0.04)} />;
      })}
    </g>
  );
};

/** A bare or burnt tree. */
const BareTree = ({ c = '#6b4a30' }: { c?: string }) => (
  <path d="M0 0 L0 -26 M0 -12 L-9 -22 M0 -17 L9 -28 M-9 -22 L-13 -26 M9 -28 L11 -33 M0 -26 L-3 -32" stroke={c} strokeWidth={2.8} strokeLinecap="round" fill="none" />
);

function drawProp(kind: Kind, seed: number) {
  switch (kind) {
    case 'tree': return <RoundTree />;
    case 'forest': return <g>{[[-16, -4, 1.05, '#4f9e3f'], [14, -6, 1, '#5aae46'], [0, 4, 1.2, '#3f8f3a'], [-22, 8, 0.9, '#5fb04a'], [22, 7, 0.95, '#4a9a3c']].map(([x, y, s, c], i) => <RoundTree key={i} x={x as number} y={y as number} s={s as number} c={c as string} />)}</g>;
    case 'pine': return <Pine x={0} y={0} s={0.85} c="#3f8f3a" />;
    case 'acacia': return <Acacia x={0} y={0} s={0.9} c="#7fa63a" />;
    case 'deadtree': return <BareTree />;
    case 'burnt': return <g><ellipse cx={0} cy={0} rx={14} ry={4} fill="#2a1a12" opacity={0.45} /><BareTree c="#2a2220" /></g>;
    case 'stumps': return <g>{[[-14, 0], [0, -7], [12, 2], [-4, 8], [16, -9]].map(([x, y], i) => <Stump key={i} x={x} y={y} s={1.1} />)}</g>;
    case 'logtruck': return <g transform="translate(-24 0)"><LogTruck x={0} y={0} /></g>;
    case 'rocks': return <g><Rock x={-8} y={0} s={0.9} c="#8a6a4a" /><Rock x={8} y={3} s={0.7} c="#7a5a3a" /></g>;
    case 'city': {
      const cols = ['#f2c14e', '#f4a261', '#8ecae6', '#e76f51', '#cfd8dc', '#90be6d'];
      return <g>{[[-26, 0, 12, 30], [-12, 4, 13, 44], [3, -2, 12, 26], [-4, 10, 14, 20], [16, 6, 12, 36]].map(([x, y, w, h], i) => <Box key={i} x={x} y={y} w={w} h={h} d={6} c={cols[(i + seed) % cols.length]} />)}</g>;
    }
    case 'skyline': {
      const cols = ['#9aa7b4', '#b6c2cc', '#7fa3b8', '#c9a27e', '#8a96a3'];
      return <g>{[[-30, 2, 13, 52], [-15, -2, 12, 70], [0, 4, 14, 46], [15, -1, 12, 62], [-8, 12, 16, 30], [10, 14, 14, 24]].map(([x, y, w, h], i) => <Box key={i} x={x} y={y} w={w} h={h} d={6} c={cols[i % cols.length]} />)}</g>;
    }
    case 'house': return <Box x={-9} y={0} w={18} h={13} d={7} c="#f1e3c4" roof="#c0563d" />;
    case 'factory': return (
      <g>
        <Box x={-18} y={0} w={30} h={16} d={8} c="#a8a29a" />
        <rect x={4} y={-46} width={8} height={32} fill="#e9e4dc" />
        {[0, 1, 2].map((k) => <rect key={k} x={4} y={-44 + k * 10} width={8} height={4} fill="#c0563d" />)}
        <rect x={12} y={-46} width={3} height={32} fill="#b9b2a8" />
      </g>
    );
    case 'smoke': return <g transform="translate(8 -48) scale(1.25)"><Smoke x={0} y={0} /></g>;
    case 'statue': return (
      <g>
        <polygon points="-9,0 9,0 7,-8 -7,-8" fill="#c9bfa8" />
        <polygon points="-4,-8 4,-8 3,-30 -3,-30" fill="#6fb89a" />
        <circle cx={0} cy={-33} r={3.4} fill="#6fb89a" />
        <path d="M2 -26 L8 -40" stroke="#6fb89a" strokeWidth={2.4} strokeLinecap="round" />
        <polygon points="6,-43 10,-43 8,-48" fill="#f2c14e" />
      </g>
    );
    case 'pipe': return (
      <g>
        <rect x={-6} y={-12} width={22} height={11} rx={2} fill="#7d838b" />
        <ellipse cx={16} cy={-6.5} rx={3.5} ry={5.5} fill="#4a4f56" />
        <ellipse cx={16} cy={-6.5} rx={2} ry={3.6} fill="#2a2d32" />
      </g>
    );
    case 'sewage': return <path d="M17 -4 Q24 0 24 10 Q30 18 40 18 L30 22 Q20 22 18 12 Z" fill="#7a6a3a" opacity={0.9} />;
    case 'oil': return <g><path d="M-30 -8 Q-14 -22 8 -14 Q32 -12 28 4 Q14 18 -8 12 Q-34 10 -30 -8 Z" fill="#17161c" /><path d="M-16 -8 Q-4 -14 8 -8" stroke="#4a4a5a" strokeWidth={2} fill="none" /></g>;
    case 'trash': return <Trash x={0} y={0} n={12} spread={22} seed={seed} />;
    case 'boat': return <Boat x={0} y={0} c="#c0563d" />;
    case 'eiffel': return (
      <g stroke="#5a4636" strokeLinejoin="round">
        <polygon points="-14,0 -3,-38 3,-38 14,0 8,0 2,-24 -2,-24 -8,0" fill="#7a6250" strokeWidth={1} />
        <polygon points="-3,-38 3,-38 1.4,-62 -1.4,-62" fill="#8a705c" strokeWidth={1} />
        <path d="M-10 -14 L10 -14 M-6 -28 L6 -28 M-2.5 -48 L2.5 -48" strokeWidth={2.2} />
        <path d="M0 -62 L0 -70" strokeWidth={1.4} />
      </g>
    );
    case 'thermometer': return (
      <g>
        <rect x={-5} y={-54} width={10} height={46} rx={5} fill="#f4f1ec" stroke="#c9c2b8" strokeWidth={1} />
        <rect x={-2} y={-44} width={4} height={36} rx={2} fill="#e0473a" />
        <circle cx={0} cy={-6} r={8} fill="#e0473a" stroke="#c9c2b8" strokeWidth={1} />
        {[0, 1, 2, 3].map((k) => <rect key={k} x={5} y={-48 + k * 9} width={4} height={1.4} fill="#9a9288" />)}
      </g>
    );
    case 'pagoda': return <Pagoda x={0} y={0} />;
    case 'watertower': return <WaterTower x={0} y={0} />;
    case 'elephant': return <Elephant x={0} y={0} />;
    case 'heap': return (
      <g>
        <polygon points="-38,12 -16,-16 2,-26 20,-18 40,12" fill="#77706a" />
        <polygon points="2,-26 20,-18 40,12 10,12" fill="#5f5852" />
        {Array.from({ length: 26 }, (_, j) => {
          const dx = ((j * 37) % 64) - 32, dy = ((j * 23) % 28) - 18 + Math.abs(dx) * 0.28;
          return <Cube key={j} x={dx} y={dy} s={2.4 + (j % 3) * 0.7} c={['#e07a5f', '#7fd3ff', '#f2c14e', '#c084fc', '#e9ecef', '#7bd389', '#ff8fa3', '#9aa3ad'][j % 8]} />;
        })}
        {[[-26, 8], [-2, -18], [12, 8], [30, 8], [8, -14], [-16, -4], [22, -4]].map(([dx, dy], j) => <ellipse key={`b${j}`} cx={dx} cy={dy} rx={5} ry={4} fill="#1d1f24" />)}
      </g>
    );
    case 'excavator': return <g transform="translate(-10 0)"><Excavator x={0} y={0} /></g>;
    case 'containers': return <g>{[[-12, 0, '#e76f51'], [4, -2, '#2a9d8f'], [-4, 8, '#f2c14e']].map(([x, y, c], i) => <Box key={i} x={x as number} y={y as number} w={14} h={8} d={6} c={c as string} />)}</g>;
    case 'iceberg': return <Iceberg x={0} y={0} s={1.1} />;
    case 'polarbear': return (
      <g>
        <ellipse cx={2} cy={0} rx={18} ry={3.5} fill="#7fb8d6" opacity={0.5} />
        <polygon points="-16,-6 -12,-18 6,-20 14,-12 12,-4" fill="#f6f4ee" />
        <polygon points="6,-20 18,-20 22,-14 14,-12" fill="#e9e5dc" />
        <circle cx={20} cy={-17} r={1.2} fill="#1d2433" />
        {[-13, -5, 3, 9].map((dx) => <rect key={dx} x={dx} y={-7} width={4.5} height={7} fill="#e3dfd5" />)}
      </g>
    );
    case 'penguins': return <g>{[[-8, 0], [2, 3], [10, -2]].map(([x, y], i) => <Penguin key={i} x={x} y={y} />)}</g>;
    case 'ice': return <g>{[[-6, 0], [6, 3], [0, -6]].map(([dx, dy], j) => <Cube key={j} x={dx} y={dy} s={4.5 - j} c={j === 1 ? '#bfe2f5' : '#f4fbff'} />)}</g>;
    case 'whale': return <Whale x={0} y={0} />;
  }
}
