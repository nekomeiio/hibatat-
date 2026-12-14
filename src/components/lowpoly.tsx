import type { ReactNode } from 'react';

// A tiny low-poly art kit for the world board. Every shape is two or three flat facets,
// lit from the upper left, so the whole map reads as one consistent miniature world.

export type Pt = [number, number];
export const pts = (a: Pt[]) => a.map((p) => p.join(',')).join(' ');

export const mix = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const k = Math.max(0, Math.min(1, t));
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - k) + ((pb >> sh) & 255) * k);
  return `#${[ch(16), ch(8), ch(0)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};
export const shade = (c: string, amt: number) => (amt >= 0 ? mix(c, '#ffffff', amt) : mix(c, '#000000', -amt));

/** An island: a faceted top surface extruded into cliffs that drop into the sea. */
export function Slab({ outline, depth, top, cliff, children }: { outline: Pt[]; depth: number; top: string; cliff: string; children?: ReactNode }) {
  const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length;
  const cy = outline.reduce((s, p) => s + p[1], 0) / outline.length;
  const down = (p: Pt, d = depth): Pt => [p[0], p[1] + d];
  return (
    <g>
      {/* soft shadow and foam ring on the water */}
      <polygon points={pts(outline.map((p) => down([p[0] + 8, p[1] + 6], depth + 10)))} fill="#0d3a6b" opacity={0.28} />
      <polygon points={pts(outline.map((p) => down([cx + (p[0] - cx) * 1.03, cy + (p[1] - cy) * 1.05], depth - 4)))} fill="none" stroke="#dff6ff" strokeWidth={3} opacity={0.55} />
      {/* cliffs: one quad per edge, alternating facets, with a darker stratum */}
      {outline.map((p, i) => {
        const q = outline[(i + 1) % outline.length];
        const f = i % 2 ? shade(cliff, -0.12) : cliff;
        return (
          <g key={i}>
            <polygon points={pts([p, q, down(q), down(p)])} fill={f} />
            <polygon points={pts([down(p, depth * 0.55), down(q, depth * 0.55), down(q), down(p)])} fill={shade(f, -0.18)} />
          </g>
        );
      })}
      {/* faceted top */}
      {outline.map((p, i) => {
        const q = outline[(i + 1) % outline.length];
        return <polygon key={`t${i}`} points={pts([[cx, cy], p, q])} fill={shade(top, ((i % 3) - 1) * 0.05)} />;
      })}
      <polygon points={pts(outline)} fill="none" stroke={shade(top, 0.18)} strokeWidth={1.5} strokeLinejoin="round" opacity={0.6} />
      {children}
    </g>
  );
}

export function Tree({ x, y, s = 1, c = '#6fa83a', dead = false }: { x: number; y: number; s?: number; c?: string; dead?: boolean }) {
  if (dead) {
    return (
      <g stroke="#6b4a30" strokeWidth={2.2 * s} strokeLinecap="round" fill="none">
        <path d={`M${x} ${y} L${x} ${y - 26 * s} M${x} ${y - 14 * s} L${x - 9 * s} ${y - 24 * s} M${x} ${y - 18 * s} L${x + 8 * s} ${y - 28 * s}`} />
      </g>
    );
  }
  return (
    <g>
      <ellipse cx={x + 3 * s} cy={y} rx={10 * s} ry={2.6 * s} fill="#2a1e10" opacity={0.16} />
      <polygon points={pts([[x - 2.4 * s, y], [x - 1.6 * s, y - 13 * s], [x + 1.6 * s, y - 13 * s], [x + 2.4 * s, y]])} fill="#7a4f2c" />
      <polygon points={pts([[x - 2.4 * s, y], [x - 1.6 * s, y - 13 * s], [x, y - 13 * s], [x, y]])} fill="#93643a" />
      <polygon points={pts([[x, y - 42 * s], [x - 16 * s, y - 24 * s], [x - 12 * s, y - 12 * s], [x - 1 * s, y - 20 * s]])} fill={shade(c, 0.16)} />
      <polygon points={pts([[x, y - 42 * s], [x + 15 * s, y - 25 * s], [x + 13 * s, y - 13 * s], [x - 1 * s, y - 20 * s]])} fill={shade(c, -0.06)} />
      <polygon points={pts([[x - 12 * s, y - 12 * s], [x - 1 * s, y - 20 * s], [x + 13 * s, y - 13 * s], [x + 1 * s, y - 8 * s]])} fill={shade(c, -0.24)} />
    </g>
  );
}

export function Pine({ x, y, s = 1, c = '#4f8f3a' }: { x: number; y: number; s?: number; c?: string }) {
  return (
    <g>
      <rect x={x - 2 * s} y={y - 8 * s} width={4 * s} height={8 * s} fill="#6b4428" />
      {[0, 1].map((k) => {
        const t = y - 8 * s - k * 12 * s;
        return (
          <g key={k}>
            <polygon points={pts([[x, t - 22 * s], [x - (13 - k * 3) * s, t], [x, t]])} fill={shade(c, 0.1)} />
            <polygon points={pts([[x, t - 22 * s], [x + (13 - k * 3) * s, t], [x, t]])} fill={shade(c, -0.15)} />
          </g>
        );
      })}
    </g>
  );
}

export function Acacia({ x, y, s = 1, c = '#8aa83a' }: { x: number; y: number; s?: number; c?: string }) {
  return (
    <g>
      <path d={`M${x} ${y} L${x} ${y - 18 * s} L${x - 6 * s} ${y - 26 * s} M${x} ${y - 18 * s} L${x + 7 * s} ${y - 26 * s}`} stroke="#6b4428" strokeWidth={2.5 * s} fill="none" />
      <polygon points={pts([[x - 20 * s, y - 26 * s], [x - 10 * s, y - 34 * s], [x + 12 * s, y - 35 * s], [x + 22 * s, y - 27 * s]])} fill={shade(c, 0.08)} />
      <polygon points={pts([[x - 20 * s, y - 26 * s], [x + 22 * s, y - 27 * s], [x + 12 * s, y - 22 * s], [x - 12 * s, y - 22 * s]])} fill={shade(c, -0.18)} />
    </g>
  );
}

export function Stump({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g>
      <rect x={x - 5 * s} y={y - 7 * s} width={10 * s} height={7 * s} fill="#8a5a33" />
      <ellipse cx={x} cy={y - 7 * s} rx={5 * s} ry={2.2 * s} fill="#d9b07a" />
    </g>
  );
}

/** An isometric box: front, side and top faces. Optional pitched roof. */
export function Box({ x, y, w, h, d = 10, c, roof }: { x: number; y: number; w: number; h: number; d?: number; c: string; roof?: string }) {
  const dx = d, dy = d * 0.55;
  return (
    <g>
      <polygon points={pts([[x, y], [x + w, y], [x + w, y - h], [x, y - h]])} fill={c} />
      <polygon points={pts([[x + w, y], [x + w + dx, y - dy], [x + w + dx, y - h - dy], [x + w, y - h]])} fill={shade(c, -0.22)} />
      {roof ? (
        <>
          <polygon points={pts([[x - 2, y - h], [x + w / 2, y - h - w * 0.45], [x + w + 2, y - h]])} fill={roof} />
          <polygon points={pts([[x + w / 2, y - h - w * 0.45], [x + w / 2 + dx, y - h - w * 0.45 - dy], [x + w + dx + 2, y - h - dy], [x + w + 2, y - h]])} fill={shade(roof, -0.2)} />
        </>
      ) : (
        <polygon points={pts([[x, y - h], [x + w, y - h], [x + w + dx, y - h - dy], [x + dx, y - h - dy]])} fill={shade(c, 0.15)} />
      )}
      {h > 14 && w > 10 && Array.from({ length: Math.floor(h / 10) }, (_, r) => (
        <rect key={r} x={x + 3} y={y - h + 4 + r * 10} width={w - 6} height={3} fill={shade(c, 0.35)} opacity={0.6} />
      ))}
    </g>
  );
}

export function Smoke({ x, y, o = 1 }: { x: number; y: number; o?: number }) {
  if (o <= 0.02) return null;
  return (
    <g className="lp-smoke" opacity={o}>
      <polygon points={pts([[x - 6, y], [x + 2, y - 9], [x + 10, y - 2], [x + 3, y + 5]])} fill="#8b8f98" />
      <polygon points={pts([[x + 2, y - 12], [x + 13, y - 22], [x + 23, y - 13], [x + 12, y - 5]])} fill="#a3a7ae" />
      <polygon points={pts([[x + 14, y - 26], [x + 27, y - 36], [x + 37, y - 25], [x + 25, y - 17]])} fill="#babec4" />
    </g>
  );
}

export function Iceberg({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g>
      <polygon points={pts([[x - 16 * s, y], [x - 8 * s, y - 20 * s], [x + 4 * s, y - 26 * s], [x + 2 * s, y]])} fill="#ffffff" />
      <polygon points={pts([[x + 2 * s, y], [x + 4 * s, y - 26 * s], [x + 18 * s, y - 12 * s], [x + 16 * s, y]])} fill="#bfe2f5" />
      <polygon points={pts([[x - 16 * s, y], [x + 16 * s, y], [x + 10 * s, y + 5 * s], [x - 12 * s, y + 5 * s]])} fill="#8fcbe8" />
    </g>
  );
}

export const Penguin = ({ x, y }: { x: number; y: number }) => (
  <g>
    <ellipse cx={x} cy={y - 7} rx={4} ry={7} fill="#1d2433" />
    <ellipse cx={x + 1} cy={y - 6} rx={2.4} ry={5} fill="#fff" />
    <polygon points={pts([[x + 2, y - 12], [x + 6, y - 11], [x + 2, y - 10]])} fill="#ffb347" />
  </g>
);

export const Seal = ({ x, y }: { x: number; y: number }) => (
  <g>
    <path d={`M${x - 12} ${y} Q${x - 4} ${y - 9} ${x + 8} ${y - 6} Q${x + 13} ${y - 4} ${x + 12} ${y} Z`} fill="#7d8a95" />
    <circle cx={x + 9} cy={y - 5} r={0.9} fill="#1d2433" />
  </g>
);

export const Elephant = ({ x, y }: { x: number; y: number }) => (
  <g>
    <polygon points={pts([[x - 16, y - 8], [x - 12, y - 22], [x + 6, y - 24], [x + 12, y - 14], [x + 10, y - 8]])} fill="#8a8f98" />
    <polygon points={pts([[x + 6, y - 24], [x + 18, y - 22], [x + 20, y - 8], [x + 16, y - 2], [x + 12, y - 14]])} fill="#737983" />
    {[-12, -4, 4].map((dx) => <rect key={dx} x={x + dx} y={y - 9} width={4} height={9} fill="#6b707a" />)}
    <path d={`M${x + 18} ${y - 14} Q${x + 24} ${y - 6} ${x + 21} ${y}`} stroke="#6b707a" strokeWidth={3} fill="none" />
  </g>
);

export const Gazelle = ({ x, y }: { x: number; y: number }) => (
  <g>
    <polygon points={pts([[x - 7, y - 7], [x + 5, y - 8], [x + 8, y - 13], [x + 10, y - 11], [x + 6, y - 5], [x - 6, y - 4]])} fill="#c9925a" />
    <path d={`M${x - 5} ${y - 5} L${x - 6} ${y} M${x + 4} ${y - 5} L${x + 5} ${y}`} stroke="#8a5a33" strokeWidth={1.4} />
  </g>
);

export function Excavator({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x - 14} y={y - 6} width={30} height={6} rx={3} fill="#333a44" />
      <Box x={x - 10} y={y - 6} w={18} h={12} d={7} c="#f2b51f" />
      <path d={`M${x + 12} ${y - 14} L${x + 26} ${y - 30} L${x + 36} ${y - 16}`} stroke="#e0a21a" strokeWidth={4} fill="none" strokeLinejoin="round" />
      <polygon points={pts([[x + 32, y - 18], [x + 40, y - 16], [x + 36, y - 8], [x + 30, y - 12]])} fill="#9a7a1a" />
    </g>
  );
}

export function LogTruck({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <Box x={x} y={y - 4} w={14} h={12} d={7} c="#f2b51f" />
      <rect x={x + 16} y={y - 9} width={30} height={5} fill="#5a4a3a" />
      {[0, 1, 2].map((r) => <rect key={r} x={x + 16} y={y - 15 - r * 4} width={30} height={4} rx={2} fill={['#a8733f', '#8a5a33', '#b5814a'][r]} />)}
      {[x + 5, x + 22, x + 38].map((cx) => <circle key={cx} cx={cx} cy={y - 2} r={4} fill="#262a30" />)}
    </g>
  );
}

export function Boat({ x, y, c = '#c0563d' }: { x: number; y: number; c?: string }) {
  return (
    <g className="lp-bob">
      <polygon points={pts([[x - 18, y - 6], [x + 20, y - 6], [x + 13, y + 3], [x - 13, y + 3]])} fill={c} />
      <polygon points={pts([[x - 13, y + 3], [x + 13, y + 3], [x + 10, y + 5], [x - 10, y + 5]])} fill={shade(c, -0.3)} />
      <Box x={x - 6} y={y - 6} w={10} h={8} d={5} c="#f1ece0" />
    </g>
  );
}

export function Trash({ x, y, n = 6, spread = 40, seed = 1 }: { x: number; y: number; n?: number; spread?: number; seed?: number }) {
  const cols = ['#7fd3ff', '#ffffff', '#e07a5f', '#f2c14e', '#9aa3ad', '#c084fc'];
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const a = (i * 2.399 + seed) % (Math.PI * 2), r = ((i * 37 + seed * 13) % 100) / 100 * spread;
        const px = x + Math.cos(a) * r * 1.4, py = y + Math.sin(a) * r * 0.6;
        return <rect key={i} x={px} y={py} width={4 + (i % 3)} height={3} rx={1} fill={cols[(i + seed) % cols.length]} transform={`rotate(${(i * 47) % 90 - 45} ${px} ${py})`} />;
      })}
    </g>
  );
}

export function WaterTower({ x, y }: { x: number; y: number }) {
  return (
    <g stroke="#6b4428" strokeWidth={1.6}>
      <path d={`M${x - 7} ${y} L${x - 4} ${y - 20} M${x + 7} ${y} L${x + 4} ${y - 20} M${x - 6} ${y - 8} L${x + 6} ${y - 8}`} fill="none" />
      <rect x={x - 8} y={y - 32} width={16} height={12} fill="#7fb3c9" stroke="#3d5a68" />
      <polygon points={pts([[x - 9, y - 32], [x, y - 38], [x + 9, y - 32]])} fill="#5a7a88" stroke="none" />
    </g>
  );
}

export function Turbine({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <polygon points={pts([[x - 1.6, y], [x + 1.6, y], [x + 0.8, y - 40], [x - 0.8, y - 40]])} fill="#f4f6f8" />
      <g className="lp-spin" style={{ transformOrigin: `${x}px ${y - 40}px` }}>
        <path d={`M${x} ${y - 40} L${x} ${y - 60} M${x} ${y - 40} L${x + 17} ${y - 30} M${x} ${y - 40} L${x - 17} ${y - 30}`} stroke="#f4f6f8" strokeWidth={2.4} strokeLinecap="round" />
      </g>
    </g>
  );
}

export function Pagoda({ x, y }: { x: number; y: number }) {
  return (
    <g>
      {[0, 1, 2].map((k) => {
        const w = 26 - k * 6, by = y - k * 14;
        return (
          <g key={k}>
            <rect x={x - w / 2 + 3} y={by - 10} width={w - 6} height={10} fill="#f1e3c4" />
            <polygon points={pts([[x - w / 2 - 5, by - 10], [x + w / 2 + 5, by - 10], [x + w / 2 - 1, by - 15], [x - w / 2 + 1, by - 15]])} fill="#c0392b" />
          </g>
        );
      })}
      <path d={`M${x} ${y - 42} L${x} ${y - 52}`} stroke="#c9a23a" strokeWidth={2} />
    </g>
  );
}

export const Bones = ({ x, y }: { x: number; y: number }) => (
  <g stroke="#f4efe2" strokeWidth={2} strokeLinecap="round">
    <path d={`M${x - 10} ${y} L${x + 10} ${y} M${x - 6} ${y} L${x - 8} ${y - 6} M${x - 1} ${y} L${x - 2} ${y - 7} M${x + 4} ${y} L${x + 4} ${y - 6}`} />
    <circle cx={x + 13} cy={y - 2} r={3} fill="#f4efe2" stroke="none" />
  </g>
);

export function Cloud({ x, y, s = 1, tint = '#ffffff' }: { x: number; y: number; s?: number; tint?: string }) {
  return (
    <g>
      <polygon points={pts([[x - 40 * s, y], [x - 26 * s, y - 20 * s], [x - 4 * s, y - 28 * s], [x + 8 * s, y]])} fill={tint} />
      <polygon points={pts([[x - 4 * s, y - 28 * s], [x + 22 * s, y - 34 * s], [x + 40 * s, y - 14 * s], [x + 8 * s, y]])} fill={shade(tint, -0.06)} />
      <polygon points={pts([[x + 8 * s, y], [x + 40 * s, y - 14 * s], [x + 48 * s, y], ])} fill={shade(tint, -0.12)} />
      <polygon points={pts([[x - 40 * s, y], [x + 48 * s, y], [x + 30 * s, y + 8 * s], [x - 26 * s, y + 8 * s]])} fill={shade(tint, -0.16)} />
    </g>
  );
}

export function Rock({ x, y, s = 1, c = '#8a6a4a' }: { x: number; y: number; s?: number; c?: string }) {
  return (
    <g className="lp-float">
      <polygon points={pts([[x - 8 * s, y], [x - 4 * s, y - 9 * s], [x + 5 * s, y - 8 * s], [x + 9 * s, y]])} fill={c} />
      <polygon points={pts([[x - 8 * s, y], [x + 9 * s, y], [x + 2 * s, y + 7 * s]])} fill={shade(c, -0.25)} />
    </g>
  );
}

export const Whale = ({ x, y }: { x: number; y: number }) => (
  <g className="lp-bob">
    <path d={`M${x - 18} ${y} Q${x} ${y - 10} ${x + 16} ${y - 2} L${x + 26} ${y - 9} L${x + 24} ${y + 2} L${x + 16} ${y + 2} Q${x} ${y + 5} ${x - 18} ${y} Z`} fill="#3d5a7a" />
    <path d={`M${x - 16} ${y + 1} Q${x} ${y + 4} ${x + 14} ${y + 1}`} stroke="#c9dde8" strokeWidth={1.5} fill="none" />
  </g>
);

// ---------- painterly kit (warm light, no outlines, chunky bevels) ----------

/** A chunky faceted boulder: five planes lit from the upper left. */
export function Boulder({ x, y, s = 1, c = '#8f8a84' }: { x: number; y: number; s?: number; c?: string }) {
  const P = (dx: number, dy: number): Pt => [x + dx * s, y + dy * s];
  return (
    <g>
      <ellipse cx={x + 2 * s} cy={y + 1 * s} rx={20 * s} ry={5 * s} fill="#2a1e10" opacity={0.18} />
      <polygon points={pts([P(-18, 0), P(-16, -12), P(-6, -20), P(-2, -6)])} fill={shade(c, 0.08)} />
      <polygon points={pts([P(-6, -20), P(8, -22), P(10, -8), P(-2, -6)])} fill={shade(c, 0.22)} />
      <polygon points={pts([P(8, -22), P(18, -12), P(20, 0), P(10, -8)])} fill={shade(c, -0.08)} />
      <polygon points={pts([P(-18, 0), P(-2, -6), P(10, -8), P(20, 0), P(4, 3)])} fill={shade(c, -0.22)} />
    </g>
  );
}

/** A spiky low-poly fern / jungle plant. */
export function Fern({ x, y, s = 1, c = '#6f9a2e' }: { x: number; y: number; s?: number; c?: string }) {
  const leaves = [-62, -34, -12, 12, 34, 62];
  return (
    <g>
      {leaves.map((a, i) => {
        const r = (a * Math.PI) / 180, len = (i % 2 ? 16 : 20) * s;
        const tx = x + Math.sin(r) * len, ty = y - Math.cos(r) * len;
        const nx = Math.cos(r) * 4 * s, ny = Math.sin(r) * 4 * s;
        const mx = x + Math.sin(r) * len * 0.45, my = y - Math.cos(r) * len * 0.45;
        return (
          <g key={i}>
            <polygon points={pts([[x, y], [mx - nx, my - ny], [tx, ty]])} fill={shade(c, 0.12)} />
            <polygon points={pts([[x, y], [mx + nx, my + ny], [tx, ty]])} fill={shade(c, -0.14)} />
          </g>
        );
      })}
    </g>
  );
}

export function GrassTuft({ x, y, s = 1, c = '#86a83a' }: { x: number; y: number; s?: number; c?: string }) {
  return (
    <g>
      {[-5, 0, 5].map((dx, i) => <polygon key={i} points={pts([[x + dx * s - 2 * s, y], [x + dx * s + dx * 0.6 * s, y - (8 + (i % 2) * 4) * s], [x + dx * s + 2 * s, y]])} fill={shade(c, i === 1 ? 0.1 : -0.08)} />)}
    </g>
  );
}

export function Leaf({ x, y, s = 1, r = 0, c = '#d9902f' }: { x: number; y: number; s?: number; r?: number; c?: string }) {
  return (
    <g transform={`rotate(${r} ${x} ${y})`}>
      <polygon points={pts([[x - 7 * s, y], [x, y - 3.5 * s], [x + 7 * s, y]])} fill={shade(c, 0.1)} />
      <polygon points={pts([[x - 7 * s, y], [x, y + 3.5 * s], [x + 7 * s, y]])} fill={shade(c, -0.12)} />
    </g>
  );
}

export function Pebbles({ x, y, n = 5, spread = 30, seed = 1, c = '#9a948c' }: { x: number; y: number; n?: number; spread?: number; seed?: number; c?: string }) {
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const px = x + (((i * 47 + seed * 31) % 100) / 100 - 0.5) * spread * 2, py = y + (((i * 29 + seed * 17) % 100) / 100 - 0.5) * spread * 0.7;
        const k = 2 + (i % 3);
        return (
          <g key={i}>
            <polygon points={pts([[px - k, py], [px - k * 0.4, py - k * 0.9], [px + k, py - k * 0.5], [px + k * 0.8, py]])} fill={shade(c, 0.12)} />
            <polygon points={pts([[px - k, py], [px + k * 0.8, py], [px, py + k * 0.5]])} fill={shade(c, -0.2)} />
          </g>
        );
      })}
    </g>
  );
}

// Restoration tech: the Ibas' cream-and-amber machines (seed vaults, solar arrays, power cells).
const CREAM = '#e8d6ae', TRIM = '#f08c1e', FRAME = '#4a4744', GLASS = '#3f9e9a';

/** A small bevelled module with an amber glow strip. */
export function PowerCell({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const P = (dx: number, dy: number): Pt => [x + dx * s, y + dy * s];
  return (
    <g>
      <ellipse cx={x + 4 * s} cy={y + 2 * s} rx={22 * s} ry={6 * s} fill="#2a1e10" opacity={0.2} />
      <polygon points={pts([P(-16, 0), P(10, 0), P(10, -26), P(-16, -26)])} fill={CREAM} />
      <polygon points={pts([P(10, 0), P(18, -5), P(18, -31), P(10, -26)])} fill={shade(CREAM, -0.2)} />
      <polygon points={pts([P(-16, -26), P(10, -26), P(18, -31), P(-8, -31)])} fill={shade(CREAM, 0.12)} />
      <polygon points={pts([P(-16, -4), P(10, -4), P(10, 0), P(-16, 0)])} fill={FRAME} />
      <polygon points={pts([P(-16, -26), P(10, -26), P(10, -22), P(-16, -22)])} fill={TRIM} />
      <rect x={x - 4 * s} y={y - 19 * s} width={4 * s} height={12 * s} rx={1.5 * s} fill="#ffd45a" className="lp-glow" />
      <rect x={x - 12 * s} y={y - 18 * s} width={6 * s} height={9 * s} fill={FRAME} />
    </g>
  );
}

/** Tilted solar panels on bevelled stands, with a power cell. */
export function SolarArray({ x, y, s = 1, panels = 2 }: { x: number; y: number; s?: number; panels?: number }) {
  return (
    <g>
      {Array.from({ length: panels }, (_, i) => {
        const ox = x + i * 34 * s;
        const P = (dx: number, dy: number): Pt => [ox + dx * s, y + dy * s];
        return (
          <g key={i}>
            <polygon points={pts([P(-6, 0), P(6, 0), P(4, -12), P(-4, -12)])} fill={shade(CREAM, -0.1)} />
            <polygon points={pts([P(-6, 0), P(6, 0), P(6, 2), P(-6, 2)])} fill={TRIM} />
            <polygon points={pts([P(-18, -10), P(16, -16), P(20, -36), P(-14, -30)])} fill={CREAM} />
            <polygon points={pts([P(-15, -12), P(14, -17), P(17.5, -34), P(-11.5, -29)])} fill="#2f4f86" />
            <path d={`M${ox - 1.5 * s} ${y - 14.5 * s} L${ox + 2 * s} ${y - 31.5 * s} M${ox - 13 * s} ${y - 20.5 * s} L${ox + 15.5 * s} ${y - 25.5 * s}`} stroke="#5b7fbf" strokeWidth={1.2 * s} />
            <polygon points={pts([P(-15, -12), P(-11.5, -29), P(-6, -30), P(-9, -13)])} fill="#ffffff" opacity={0.12} />
            <rect x={ox - 18 * s} y={y - 12 * s} width={5 * s} height={3 * s} fill={TRIM} />
          </g>
        );
      })}
      <PowerCell x={x + panels * 34 * s - 4 * s} y={y + 4 * s} s={s * 0.8} />
    </g>
  );
}

/** A seed-vault dome: bevelled cream shell, amber trim, glowing jars of seedlings inside. */
export function SeedVault({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const P = (dx: number, dy: number): Pt => [x + dx * s, y + dy * s];
  return (
    <g>
      <ellipse cx={x + 6 * s} cy={y + 3 * s} rx={46 * s} ry={10 * s} fill="#2a1e10" opacity={0.2} />
      <polygon points={pts([P(-40, 0), P(-40, -18), P(-30, -34), P(-10, -42), P(14, -42), P(32, -34), P(42, -18), P(42, 0)])} fill={CREAM} />
      <polygon points={pts([P(14, -42), P(32, -34), P(42, -18), P(42, 0), P(30, 0), P(30, -20), P(22, -32)])} fill={shade(CREAM, -0.16)} />
      <polygon points={pts([P(-30, -34), P(-10, -42), P(14, -42), P(8, -36), P(-8, -36)])} fill={shade(CREAM, 0.14)} />
      <polygon points={pts([P(-12, -40), P(10, -40), P(6, -34), P(-8, -34)])} fill={GLASS} />
      <polygon points={pts([P(-40, -4), P(42, -4), P(42, 0), P(-40, 0)])} fill={FRAME} />
      {/* doorway with shelves of glowing seedling jars */}
      <polygon points={pts([P(-26, 0), P(-26, -20), P(-20, -26), P(-4, -26), P(2, -20), P(2, 0)])} fill={FRAME} />
      <polygon points={pts([P(-22, 0), P(-22, -18), P(-18, -22), P(-6, -22), P(-2, -18), P(-2, 0)])} fill="#3a2f22" />
      {[[-17, -15], [-10, -15], [-17, -7], [-10, -7]].map(([dx, dy], i) => (
        <g key={i}>
          <rect x={x + dx * s} y={y + dy * s} width={5 * s} height={6 * s} rx={1 * s} fill="#6fd6c0" opacity={0.85} />
          <path d={`M${x + (dx + 2.5) * s} ${y + (dy + 5) * s} l0 -3 m0 1 l-1.5 -1.5 m1.5 1 l1.5 -1.5`} stroke="#3f9a3a" strokeWidth={0.9 * s} />
        </g>
      ))}
      <rect x={x - 22 * s} y={y - 25 * s} width={18 * s} height={2 * s} fill="#ffd45a" className="lp-glow" />
      <polygon points={pts([P(-26, 0), P(2, 0), P(6, 6), P(-30, 6)])} fill={FRAME} />
      <path d={`M${x - 24 * s} ${y + 3 * s} L${x + 2 * s} ${y + 3 * s}`} stroke={TRIM} strokeWidth={1.4 * s} />
      {/* window */}
      <polygon points={pts([P(10, -6), P(10, -20), P(16, -26), P(26, -24), P(26, -6)])} fill={FRAME} />
      <polygon points={pts([P(12, -8), P(12, -19), P(17, -23), P(24, -22), P(24, -8)])} fill={GLASS} opacity={0.9} />
      <rect x={x + 15 * s} y={y - 18 * s} width={5 * s} height={7 * s} rx={1 * s} fill="#9cf0dc" opacity={0.8} />
      {/* trim, antenna, sprouting plants */}
      <polygon points={pts([P(30, -20), P(42, -18), P(42, -14), P(30, -16)])} fill={TRIM} />
      <rect x={x + 34 * s} y={y - 54 * s} width={2.4 * s} height={18 * s} fill={FRAME} />
      <rect x={x + 33.4 * s} y={y - 58 * s} width={3.6 * s} height={5 * s} fill={TRIM} />
      <Fern x={x - 30 * s} y={y - 30 * s} s={0.6 * s} />
      <Fern x={x + 20 * s} y={y - 38 * s} s={0.55 * s} />
    </g>
  );
}

/** A rusty hunting trap left behind by people, chain and all. */
export function BearTrap({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const rust = '#a0522d';
  return (
    <g>
      <ellipse cx={x} cy={y + 2 * s} rx={20 * s} ry={6 * s} fill="#2a1e10" opacity={0.18} />
      <ellipse cx={x} cy={y} rx={16 * s} ry={6 * s} fill="none" stroke={shade(rust, -0.15)} strokeWidth={3 * s} />
      {Array.from({ length: 9 }, (_, i) => {
        const a = Math.PI + (i / 8) * Math.PI;
        const bx = x + Math.cos(a) * 16 * s, by = y + Math.sin(a) * 6 * s;
        return <polygon key={i} points={pts([[bx - 2.5 * s, by], [bx, by - 6 * s], [bx + 2.5 * s, by]])} fill={shade(rust, (i % 2) * 0.12)} />;
      })}
      <ellipse cx={x} cy={y - 1 * s} rx={6 * s} ry={2.5 * s} fill={shade(rust, 0.1)} />
      {[0, 1, 2].map((i) => <ellipse key={i} cx={x + (20 + i * 6) * s} cy={y + (2 - i) * s} rx={3.2 * s} ry={2 * s} fill="none" stroke={shade(rust, -0.1)} strokeWidth={1.6 * s} />)}
    </g>
  );
}

/** Ground clutter that sells the painterly look: tufts, pebbles and the odd fallen leaf. */
export function Scatter({ x, y, w, h, n = 10, seed = 1, p = 0, dry = false }: { x: number; y: number; w: number; h: number; n?: number; seed?: number; p?: number; dry?: boolean }) {
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const px = x + (((i * 61 + seed * 37) % 100) / 100) * w, py = y + (((i * 43 + seed * 23) % 100) / 100) * h;
        const k = i % 4;
        if (k === 0) return <Pebbles key={i} x={px} y={py} n={3} spread={8} seed={i + seed} />;
        if (k === 1) return <Leaf key={i} x={px} y={py} r={(i * 47) % 180} c={dry || p < 0.5 ? '#c97f2a' : '#8fb83a'} />;
        if (k === 2) return <GrassTuft key={i} x={px} y={py} c={mix(dry ? '#b59a4a' : '#9aa84a', '#6fae34', p)} />;
        return <Fern key={i} x={px} y={py} s={0.55} c={mix('#8a9a3a', '#5f9a2e', p)} />;
      })}
    </g>
  );
}
