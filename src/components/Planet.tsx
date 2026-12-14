// The menu's floating home world. (The in-game map lives in WorldBoard.tsx.)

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
