import type { CSSProperties } from 'react';
import type { GameState, ZoneId } from '../game/types';
import { ZONES, ZONE_IDS } from '../data/content';
import { FLOWS, FLOW_COLOR, WILDLIFE } from '../data/world';
import { zoneProgress } from '../game/helpers';
import { routeStormy } from '../game/world';

const mix = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
};

/** Where each zone sits on the face of the hub planet (viewBox 400×400). */
export const GLOBE_POS: Record<ZoneId, { x: number; y: number }> = {
  americas: { x: 112, y: 170 },
  europe: { x: 208, y: 104 },
  asia: { x: 296, y: 150 },
  africa: { x: 214, y: 214 },
  oceania: { x: 298, y: 262 },
  antarctica: { x: 200, y: 328 },
};

const LAND: Record<ZoneId, string> = {
  americas: 'M70 120 Q100 92 132 108 Q150 128 138 150 Q156 170 146 196 Q132 236 112 250 Q98 232 100 206 Q80 190 74 164 Q60 140 70 120 Z',
  europe: 'M172 92 Q196 70 226 78 Q246 90 240 112 Q224 128 202 126 Q180 122 172 92 Z',
  asia: 'M248 104 Q286 82 330 104 Q352 126 340 152 Q322 176 296 172 Q270 180 256 158 Q240 132 248 104 Z',
  africa: 'M186 172 Q214 156 240 170 Q252 196 244 226 Q232 258 214 262 Q198 240 194 214 Q180 196 186 172 Z',
  oceania: 'M272 244 Q300 230 326 244 Q334 266 318 282 Q292 290 276 276 Q264 260 272 244 Z M332 222 Q342 218 346 228 Q340 236 332 222 Z',
  antarctica: 'M120 330 Q160 308 200 312 Q244 308 282 330 Q262 352 200 356 Q140 352 120 330 Z',
};

const DAMAGED = '#8c7a5c';
const HEALTHY: Record<ZoneId, string> = {
  americas: '#57c46b', europe: '#6fcf6a', asia: '#5cc77a', africa: '#b9d45a', oceania: '#3fae5a', antarctica: '#eaf7ff',
};

function arc(a: ZoneId, b: ZoneId) {
  const pa = GLOBE_POS[a], pb = GLOBE_POS[b];
  const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
  // Bulge away from the planet centre so routes read as arcs over the surface.
  const dx = mx - 200, dy = my - 200, len = Math.hypot(dx, dy) || 1;
  const bulge = 26;
  return `M${pa.x} ${pa.y} Q${mx + (dx / len) * bulge} ${my + (dy / len) * bulge} ${pb.x} ${pb.y}`;
}

interface PlanetProps {
  state: GameState;
  me: ZoneId;
  reachable: ZoneId[];
  onZone: (z: ZoneId) => void;
}

export function Planet({ state, me, reachable, onZone }: PlanetProps) {
  const ev = state.events.active;
  const closed = ev?.kind === 'shiftingEarth' ? ev.closed : [];
  const opened = ev?.kind === 'shiftingEarth' ? ev.opened : [];
  const isNew = (a: ZoneId, b: ZoneId) => opened.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  const health = ZONE_IDS.reduce((s, z) => s + zoneProgress(state.zones[z]), 0) / ZONE_IDS.length;
  const c = state.world.caravan;
  const now = state.now;
  const raft = (() => {
    if (!c.to) return GLOBE_POS[c.zone];
    const t = Math.min(1, Math.max(0, 1 - (c.arriveAt - now) / 20_000));
    const a = GLOBE_POS[c.zone], b = GLOBE_POS[c.to];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  })();

  return (
    <div className="planet">
      <svg viewBox="0 0 400 400" className="planet__svg" role="group" aria-label="Earth">
        <defs>
          <radialGradient id="pl-atmo" cx="50%" cy="50%" r="50%">
            <stop offset="80%" stopColor="#7ff0ff" stopOpacity={0.0} />
            <stop offset="88%" stopColor="#7ff0ff" stopOpacity={0.45} />
            <stop offset="100%" stopColor="#7ff0ff" stopOpacity={0} />
          </radialGradient>
          <radialGradient id="pl-sea" cx="38%" cy="32%" r="80%">
            <stop offset="0%" stopColor={mix('#4f6f8f', '#3fb6ff', health)} />
            <stop offset="65%" stopColor={mix('#2c4560', '#1a6fd1', health)} />
            <stop offset="100%" stopColor="#10224a" />
          </radialGradient>
          <radialGradient id="pl-shade" cx="30%" cy="26%" r="85%">
            <stop offset="0%" stopColor="#fff" stopOpacity={0.28} />
            <stop offset="55%" stopColor="#fff" stopOpacity={0} />
            <stop offset="100%" stopColor="#050a2a" stopOpacity={0.55} />
          </radialGradient>
          <clipPath id="pl-clip"><circle cx="200" cy="200" r="170" /></clipPath>
          <filter id="pl-soft"><feGaussianBlur stdDeviation="1.2" /></filter>
        </defs>

        <circle cx="200" cy="200" r="196" fill="url(#pl-atmo)" />
        <circle cx="200" cy="200" r="170" fill="url(#pl-sea)" />

        <g clipPath="url(#pl-clip)">
          {/* ocean shimmer */}
          <g className="planet__waves" opacity={0.25}>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <path key={i} d={`M${20 + i * 60} ${60 + i * 52} q12 -6 24 0 t24 0`} stroke="#bfefff" strokeWidth={2} fill="none" strokeLinecap="round" />
            ))}
          </g>
          {ZONE_IDS.map((z) => {
            const p = zoneProgress(state.zones[z]);
            return (
              <g key={z} className={`land ${z === me ? 'is-here' : ''}`}>
                <path d={LAND[z]} fill={mix('#5a4a36', '#2f6f3a', p)} transform="translate(0 5)" opacity={0.5} />
                <path d={LAND[z]} fill={mix(DAMAGED, HEALTHY[z], p)} stroke={mix('#4d4130', '#2e7d32', p)} strokeWidth={2.5} strokeLinejoin="round" />
                {/* tufts of forest appear as zones heal */}
                {p > 0.2 && z !== 'antarctica' && (
                  <g fill={mix('#6f8f4a', '#2f9e55', p)}>
                    <circle cx={GLOBE_POS[z].x - 14} cy={GLOBE_POS[z].y + 16} r={4 + p * 4} />
                    <circle cx={GLOBE_POS[z].x + 16} cy={GLOBE_POS[z].y + 12} r={3 + p * 4} />
                  </g>
                )}
              </g>
            );
          })}
          {/* swirling clouds, after the reference planet */}
          <g className="planet__clouds" fill="#c9fbff" opacity={0.55}>
            <path d="M40 230 q20 -22 46 -6 q10 -16 30 -4 q-6 18 -30 14 q-24 12 -46 -4 Z" />
            <path d="M250 60 q22 -16 44 0 q16 -10 30 4 q-20 14 -40 6 q-18 6 -34 -10 Z" />
            <path d="M300 200 q16 -18 38 -4 q6 14 -12 16 q-16 6 -26 -12 Z" />
            <path d="M150 260 q14 -10 28 0 q-8 10 -28 0 Z" />
          </g>
        </g>
        <circle cx="200" cy="200" r="170" fill="url(#pl-shade)" pointerEvents="none" />
        <circle cx="200" cy="200" r="170" fill="none" stroke="#a9f3ff" strokeOpacity={0.35} strokeWidth={2} />

        {/* planetary flows: pollution and heat travelling between zones */}
        {FLOWS.map((f, i) => {
          const amt = state.world.flowNow[i] ?? 0;
          if (amt < 0.02) return null;
          return (
            <path
              key={`f${i}`}
              d={arc(f.from, f.to)}
              className="flow"
              stroke={FLOW_COLOR[f.what]}
              strokeWidth={1.5 + amt * 5}
              opacity={Math.min(0.9, 0.25 + amt * 1.4)}
            >
              <title>{`${f.what} → via ${f.via}`}</title>
            </path>
          );
        })}

        {/* routes */}
        {closed.map(([a, b]) => <path key={`x${a}${b}`} d={arc(a, b)} className="route route--closed" />)}
        {state.routes.map(([a, b]) => {
          const mine = a === me || b === me;
          const storm = routeStormy(state, a, b);
          return <path key={a + b} d={arc(a, b)} className={`route ${mine ? 'route--mine' : ''} ${isNew(a, b) ? 'route--new' : ''} ${storm ? 'route--storm' : ''}`} />;
        })}

        {/* Driftwood caravan */}
        <g className="raft" transform={`translate(${raft.x - 10} ${raft.y - 30})`}>
          <title>Driftwood Traders{c.stalled ? ` — ${c.stalled}` : ''}</title>
          <path d="M0 14 L20 14 L17 19 L3 19 Z" fill="#8a5a33" stroke="#3b2414" strokeWidth={1.2} />
          <path d="M10 2 L10 14 M10 3 L17 11 L10 11" fill="#f3e2b8" stroke="#3b2414" strokeWidth={1.2} />
        </g>
      </svg>

      {/* zone pins are HTML so they stay crisp and clickable */}
      {ZONE_IDS.map((z) => {
        const p = zoneProgress(state.zones[z]);
        const here = state.players.filter((x) => x.zone === z);
        const inc = state.incidents.active[z];
        const critical = state.world.pressure[z] >= 100 && !inc;
        const style: CSSProperties = { left: `${(GLOBE_POS[z].x / 400) * 100}%`, top: `${(GLOBE_POS[z].y / 400) * 100}%` };
        const canGo = reachable.includes(z);
        return (
          <button
            key={z}
            className={`pin ${z === me ? 'is-here' : ''} ${canGo ? 'is-reachable' : ''} ${state.zones[z].reachedFull ? 'is-full' : ''}`}
            style={style}
            onClick={() => onZone(z)}
            disabled={z !== me && !canGo}
          >
            <span className="pin__ring" style={{ ['--p' as string]: `${p * 360}deg` }}>
              <span className="pin__pct">{Math.round(p * 100)}</span>
            </span>
            <span className="pin__name">{ZONES[z].name}</span>
            {inc && <span className="pin__alert" title={inc.label}>!</span>}
            {critical && <span className="pin__alert pin__alert--critical" title="Environmental pressure is critical">!</span>}
            {state.zones[z].reachedFull && <span className="pin__star">★</span>}
            <span className="pin__heads">
              {here.slice(0, 4).map((x) => <img key={x.id} src={`/ibas/${x.iba}.png`} alt={x.id} className={x.downedAt ? 'is-down' : ''} />)}
            </span>
            <span className="pin__wild">
              {WILDLIFE.filter((w) => state.world.wildlife[w.id]?.zone === z).map((w) => <span key={w.id} title={w.name}>{w.icon}</span>)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The menu's floating home world: a tiny restored planet with the Ibas' cottage. */
export function HomeWorld() {
  return (
    <svg className="homeworld" viewBox="0 0 400 400" aria-hidden>
      <defs>
        <radialGradient id="hw-grass" cx="40%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#c3f27a" />
          <stop offset="55%" stopColor="#5fbf45" />
          <stop offset="100%" stopColor="#1f6b3a" />
        </radialGradient>
        <radialGradient id="hw-glow" cx="50%" cy="50%" r="50%">
          <stop offset="60%" stopColor="#d9ff9a" stopOpacity={0.35} />
          <stop offset="100%" stopColor="#d9ff9a" stopOpacity={0} />
        </radialGradient>
        <linearGradient id="hw-door" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fff4b0" />
          <stop offset="1" stopColor="#f2b23c" />
        </linearGradient>
      </defs>
      <circle cx="200" cy="215" r="190" fill="url(#hw-glow)" />
      {/* underside: soil and roots */}
      <path d="M58 230 Q70 350 200 372 Q330 350 342 230 Z" fill="#8a5a3a" />
      <path d="M80 250 Q120 330 200 346 Q280 330 320 250" fill="none" stroke="#6b4228" strokeWidth={6} strokeLinecap="round" opacity={0.6} />
      {/* grassy dome */}
      <circle cx="200" cy="215" r="142" fill="url(#hw-grass)" />
      <g fill="#a9e86a" opacity={0.7}>
        {Array.from({ length: 16 }, (_, i) => (
          <circle key={i} cx={90 + ((i * 47) % 220)} cy={130 + ((i * 31) % 150)} r={3 + (i % 3)} />
        ))}
      </g>
      {/* trees */}
      {[[86, 168, 1], [318, 176, 0.9], [270, 112, 0.8], [120, 252, 0.8]].map(([x, y, sc], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${sc})`} className="hw-tree">
          <rect x="-5" y="-6" width="10" height="34" rx="3" fill="#6b4228" />
          <circle cx="0" cy="-22" r="26" fill="#3fae4f" stroke="#1f6b3a" strokeWidth={3} />
          <circle cx="-16" cy="-10" r="16" fill="#58c45a" stroke="#1f6b3a" strokeWidth={3} />
          <circle cx="16" cy="-12" r="17" fill="#4cb957" stroke="#1f6b3a" strokeWidth={3} />
          <circle cx="-6" cy="-30" r="8" fill="#9be36f" opacity={0.7} />
        </g>
      ))}
      {/* the cottage */}
      <g transform="translate(150 70)">
        <path d="M-6 70 Q50 -6 106 70 Z" fill="#4cb957" stroke="#1f6b3a" strokeWidth={4} strokeLinejoin="round" />
        <path d="M10 60 Q50 10 90 60" fill="none" stroke="#9be36f" strokeWidth={4} opacity={0.6} />
        <rect x="6" y="62" width="88" height="62" rx="8" fill="#e9d6a8" stroke="#6b4228" strokeWidth={4} />
        <path d="M34 124 L34 88 Q50 70 66 88 L66 124 Z" fill="url(#hw-door)" stroke="#6b4228" strokeWidth={4} className="hw-door" />
        <circle cx="60" cy="106" r="2.5" fill="#6b4228" />
        <rect x="74" y="74" width="14" height="14" rx="3" fill="#fff0a0" stroke="#6b4228" strokeWidth={3} />
        <rect x="70" y="24" width="14" height="26" fill="#cbb68a" stroke="#6b4228" strokeWidth={3} />
        <g className="hw-smoke" fill="#ffffff" opacity={0.7}>
          <circle cx="77" cy="12" r="6" />
          <circle cx="84" cy="0" r="8" />
        </g>
      </g>
      {/* flowers */}
      {[[110, 200, '#ffd36b'], [290, 230, '#ff9fb0'], [250, 300, '#ffffff'], [160, 300, '#ffd36b'], [330, 260, '#ffffff']].map(([x, y, c], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle r="5" fill={c as string} />
          <circle r="2" fill="#f28c28" />
        </g>
      ))}
    </svg>
  );
}
