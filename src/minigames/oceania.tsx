import { useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import type { GameProps } from './Shell';
import { BackdropFade, pickOne, rand, svgPoint, useKeys, useLoop } from './kit';
import { NEST_ART, NEST_MATERIALS, OCEANIA_ART, oceaniaSrc } from './oceaniaArt';
import { SORT_ART, artSrc } from './asiaArt';

// ---------------------------------------------------------------- Build a Nest (goal)

const NB = { W: 1000, H: 560, NEST_Y: 470, NEST_W: 210, WIN_FADE_MS: 3000 };
/** Scoring: every material caught is +2, every piece of rubbish that touches the nest is −2. */
const PER_ITEM = 2, GOAL_SCORE = 24;
/** How long a caught piece takes to glide down into the bowl. */
const SETTLE_S = 0.22;
const NEST_H = NB.NEST_W / NEST_ART.r;
/** Junk people left behind: the bird mustn't weave these in. */
const JUNK = ['sort-plastic-14', 'sort-plastic-16', 'sort-metal-8', 'sort-plastic-13', 'sort-metal-35', 'sort-metal-6', 'sort-plastic-3']
  .map((src) => ({ src, r: SORT_ART.find((s) => s.src === src)?.r ?? 1 }));

type Piece = {
  id: number; src: string; good: boolean; light: boolean; x: number; y: number; vx: number; vy: number; rot: number; spin: number; w: number; h: number; phase: number;
  state: 'falling' | 'settling' | 'bounced'; settle?: { t: number; fromX: number; fromY: number; slot: InNest };
};
type Pop = { id: number; text: string; good: boolean; x: number; t: number };
type InNest = { id: number; src: string; x: number; y: number; rot: number; w: number; h: number };

export function BuildNest({ onFinish, me }: GameProps) {
  const [, setFrame] = useState(0);
  const nestX = useRef(NB.W / 2), target = useRef(NB.W / 2);
  const pieces = useRef<Piece[]>([]);
  const inNest = useRef<InNest[]>([]);
  const score = useRef(0), bad = useRef(0), spawnIn = useRef(0.4), nextId = useRef(0), t = useRef(0);
  const flash = useRef<{ text: string; t: number } | null>(null);
  const pops = useRef<Pop[]>([]);
  const squash = useRef(0);
  const [won, setWon] = useState(false);
  const done = useRef(false);
  const held = useKeys();
  const light = useMemo(() => NEST_MATERIALS.filter((m) => m.light), []);
  const heavy = useMemo(() => NEST_MATERIALS.filter((m) => !m.light), []);

  useLoop((dt) => {
    t.current += dt;
    if (!done.current) {
      if (held.current.has('ArrowLeft')) target.current = Math.max(NB.NEST_W / 2, target.current - 520 * dt);
      if (held.current.has('ArrowRight')) target.current = Math.min(NB.W - NB.NEST_W / 2, target.current + 520 * dt);
    }
    // The nest follows quickly but smoothly.
    nestX.current += (target.current - nestX.current) * Math.min(1, dt * 14);
    squash.current = Math.max(0, squash.current - dt * 4);
    if (!done.current) {
      spawnIn.current -= dt;
      if (spawnIn.current <= 0) {
        spawnIn.current = rand(0.6, 1.0);
        const isGood = Math.random() < 0.72;
        const art = isGood ? (Math.random() < 0.4 ? pickOne(light) : pickOne(heavy)) : pickOne(JUNK);
        const isLight = isGood && 'light' in art && art.light;
        const w = isLight ? rand(56, 74) : rand(64, 92), h = Math.min(w / art.r, 96);
        pieces.current.push({ id: nextId.current++, src: art.src, good: isGood, light: !!isLight, x: rand(70, NB.W - 70), y: -h, vx: 0, vy: isLight ? 30 : 60, rot: rand(0, 360), spin: isLight ? 0 : rand(-160, 160), w: h * art.r > 140 ? 140 : w, h, phase: rand(0, 6.28), state: 'falling' });
      }
    }
    // The nest's catching area: the whole bowl, so anything that touches it counts.
    const nx = nestX.current, top = NB.NEST_Y - NEST_H, half = NB.NEST_W / 2;
    const keep: Piece[] = [];
    for (const p of pieces.current) {
      if (p.state === 'settling' && p.settle) {
        // Glide from where it touched down into its spot in the bowl (following the nest as it moves).
        p.settle.t += dt;
        if (p.settle.t >= SETTLE_S) { inNest.current = [...inNest.current, p.settle.slot].slice(-14); continue; }
        keep.push(p); continue;
      }
      if (p.state === 'falling' && p.light) {
        // Leaves and feathers: slow terminal speed, swaying side to side and rocking as they drift.
        p.vy = Math.min(105, p.vy + 260 * dt);
        p.x += Math.sin(t.current * 2.2 + p.phase) * 70 * dt;
        p.rot = Math.sin(t.current * 2.2 + p.phase) * 28;
      } else if (p.state === 'falling') {
        // Sticks and rubbish drop: gravity with a little air drag.
        p.vy = Math.min(330, p.vy + 620 * dt);
        p.rot += p.spin * dt;
      } else {
        p.vy += 900 * dt; p.rot += p.spin * dt;
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      // Touching the nest: any overlap between the piece (trimmed a little) and the bowl.
      const touching = p.state === 'falling' && !done.current
        && p.y + p.h * 0.4 >= top + 8 && p.y - p.h * 0.4 <= NB.NEST_Y && Math.abs(p.x - nx) <= half + p.w * 0.3;
      if (touching && p.good) {
        score.current += PER_ITEM; squash.current = 1;
        pops.current.push({ id: p.id, text: `+${PER_ITEM}`, good: true, x: p.x, t: 0 });
        p.state = 'settling';
        p.settle = { t: 0, fromX: p.x - nx, fromY: p.y - NB.NEST_Y, slot: { id: p.id, src: p.src, x: rand(-NB.NEST_W * 0.28, NB.NEST_W * 0.28), y: rand(-NEST_H * 0.42, -NEST_H * 0.3), rot: rand(-70, 70), w: Math.min(p.w * 0.55, 60), h: Math.min(p.h * 0.55, 46) } };
        if (score.current >= GOAL_SCORE) {
          done.current = true; setWon(true);
          setTimeout(() => onFinish(true, Math.max(0, 10 - bad.current * 3)), NB.WIN_FADE_MS);
        }
        keep.push(p); continue;
      }
      if (touching) {
        // Rubbish never goes in: it bounces off and costs points.
        bad.current += 1; score.current = Math.max(0, score.current - PER_ITEM);
        pops.current.push({ id: p.id, text: `−${PER_ITEM}`, good: false, x: p.x, t: 0 });
        flash.current = { text: 'Not that — it could tangle the chick!', t: performance.now() };
        p.state = 'bounced'; p.vy = -280; p.vx = Math.sign(p.x - nx || 1) * 250; p.spin = p.vx * 1.5;
      }
      // Missed pieces just fall away — no penalty.
      if (p.y < NB.H + 80) keep.push(p);
    }
    pops.current = pops.current.map((q) => ({ ...q, t: q.t + dt })).filter((q) => q.t < 0.9);
    pieces.current = keep;
    setFrame((f) => (f + 1) % 1e6);
  });

  const onPointer = (e: RPE<SVGSVGElement>) => { if (!done.current) target.current = Math.max(NB.NEST_W / 2, Math.min(NB.W - NB.NEST_W / 2, svgPoint(e, NB.W, NB.H).x)); };
  const sq = Math.sin(squash.current * Math.PI) * 0.06;
  const now = performance.now();
  return (
    <div className="mg mg--oceania">
      <BackdropFade src={`${OCEANIA_ART}/forest.jpg`} amount={won ? 1 : (score.current / GOAL_SCORE) * 0.6} />
      <div className="mg__stats">
        <span>🪺 {score.current}/{GOAL_SCORE} points</span>
        <span className="small">{flash.current && now - flash.current.t < 1600 ? flash.current.text : 'Catch twigs, leaves, moss and feathers. Dodge the junk people left behind.'}</span>
        <span>+{PER_ITEM} per catch · −{PER_ITEM} per junk</span>
      </div>
      <svg viewBox={`0 0 ${NB.W} ${NB.H}`} className="mg-svg nest-game" onPointerMove={onPointer} onPointerDown={onPointer}>
        {pieces.current.filter((p) => p.state !== 'settling').map((p) => (
          <g key={p.id} transform={`translate(${p.x} ${p.y}) rotate(${p.rot})`}>
            <image href={p.good ? oceaniaSrc(p.src) : artSrc(p.src)} x={-p.w / 2} y={-p.h / 2} width={p.w} height={p.h} />
          </g>
        ))}
        <g transform={`translate(${nestX.current} ${NB.NEST_Y}) scale(${1 + sq} ${1 - sq})`}>
          <image href={`/ibas/${me}.png`} x={-52} y={-NEST_H - 70} width={104} height={104} />
          <ellipse cx={0} cy={6} rx={NB.NEST_W * 0.42} ry={12} fill="#2a1a0a" opacity={0.3} />
          <image href={NEST_ART.src} x={-NB.NEST_W / 2} y={-NEST_H} width={NB.NEST_W} height={NEST_H} />
          {/* What you've gathered, woven into the bowl. */}
          {inNest.current.map((n) => (
            <g key={n.id} transform={`translate(${n.x} ${n.y}) rotate(${n.rot})`}><image href={oceaniaSrc(n.src)} x={-n.w / 2} y={-n.h / 2} width={n.w} height={n.h} /></g>
          ))}
          {/* Pieces gliding in: ease from the touch point to their spot, shrinking to fit the bowl. */}
          {pieces.current.filter((p) => p.state === 'settling' && p.settle).map((p) => {
            const st = p.settle!, k = Math.min(1, st.t / SETTLE_S), e = 1 - (1 - k) * (1 - k);
            const x = st.fromX + (st.slot.x - st.fromX) * e, y = st.fromY + (st.slot.y - st.fromY) * e;
            const w = p.w + (st.slot.w - p.w) * e, h = p.h + (st.slot.h - p.h) * e, rot = p.rot + (st.slot.rot - p.rot) * e;
            return <g key={p.id} transform={`translate(${x} ${y}) rotate(${rot})`}><image href={oceaniaSrc(p.src)} x={-w / 2} y={-h / 2} width={w} height={h} /></g>;
          })}
        </g>
        {pops.current.map((q) => (
          <text key={`pop${q.id}`} x={q.x} y={NB.NEST_Y - NEST_H - 20 - q.t * 60} textAnchor="middle" className={`nest__pop ${q.good ? 'is-good' : 'is-bad'}`} opacity={1 - q.t / 0.9}>{q.text}</text>
        ))}
      </svg>
    </div>
  );
}
