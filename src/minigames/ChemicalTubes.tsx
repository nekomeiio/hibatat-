import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { BackdropFade, isTyping, useLoop, useOnce } from './kit';
import { Timer, useCountdown } from './useCountdown';
import { generate, LEVELS } from './tubesLogic';
import { CAVITY, TUBE, TubesSim, UNIT_AREA, levelFor, makeLayout } from './tubesSim';

const ART = '/games/europe';
const TIME = 240;
const GLOW_R = TUBE.h * 0.6;
/** Three chemicals, picked to differ in hue and in lightness. */
const COLOURS = [
  { name: 'acid green', base: '#4fd636', light: '#a8f56a', dark: '#2a8a1f' },
  { name: 'toxic purple', base: '#8d3dff', light: '#c493ff', dark: '#4d1aa3' },
  { name: 'hazard orange', base: '#ff8a1c', light: '#ffc46a', dark: '#b4520a' },
];

/** Paint objects made once per canvas and reused every frame. */
interface Paint {
  img: HTMLImageElement;
  cavity: Path2D;
  fill: CanvasGradient[];
  glow: CanvasGradient[];
}
function makePaint(ctx: CanvasRenderingContext2D, img: HTMLImageElement): Paint {
  const cavity = new Path2D();
  cavity.moveTo(CAVITY.x[0], CAVITY.y[0]);
  for (let i = 1; i < CAVITY.n; i++) cavity.lineTo(CAVITY.x[i], CAVITY.y[i]);
  cavity.closePath();
  // Rounded-glass shading across the tube (local coords), and a soft glow behind a finished tube.
  const fill = COLOURS.map((c) => {
    const g = ctx.createLinearGradient(TUBE.left, 0, TUBE.right, 0);
    g.addColorStop(0, c.dark); g.addColorStop(0.22, c.base); g.addColorStop(0.55, c.light); g.addColorStop(0.8, c.base); g.addColorStop(1, c.dark);
    return g;
  });
  // Centred on the origin: drawn squashed sideways into a soft ellipse around the tube.
  const glow = COLOURS.map((c) => {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, GLOW_R);
    g.addColorStop(0, c.light + 'bb'); g.addColorStop(0.45, c.base + '40'); g.addColorStop(1, c.base + '00');
    return g;
  });
  return { img, cavity, fill, glow };
}

/** Draws one frame. Reads the simulation, never changes it. */
function draw(ctx: CanvasRenderingContext2D, sim: TubesSim, paint: Paint, dpr: number) {
  const L = sim.layout, p = sim.p;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, L.W, L.H);
  // Soft contact shadows on the bench.
  ctx.fillStyle = 'rgba(20, 10, 30, 0.28)';
  for (let i = 0; i < sim.tubes.length; i++) {
    ctx.beginPath();
    ctx.ellipse(L.colX[i], L.restTop + L.tubeH * 0.985, TUBE.w * L.k * 0.42, L.tubeH * 0.025, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const pouring = p.phase !== 'idle';
  for (let i = 0; i < sim.tubes.length; i++) if (!pouring || i !== p.from) drawTube(ctx, sim, paint, i);
  if (p.phase === 'pour' || p.phase === 'drain') drawStream(ctx, sim);
  if (pouring) drawTube(ctx, sim, paint, p.from);
}

function drawTube(ctx: CanvasRenderingContext2D, sim: TubesSim, paint: Paint, i: number) {
  const L = sim.layout, t = sim.tubes[i];
  const shake = t.shake > 0 ? Math.sin(t.shake * 52) * t.shake * 0.05 * L.tubeH : 0;
  ctx.save();
  ctx.translate(t.px + shake, t.py);
  ctx.rotate(t.angle);
  ctx.scale(L.k, L.k);
  ctx.translate(-t.lx, -t.ly);

  if (t.glow > 0 && t.segN) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, t.glow * 1.4);
    ctx.translate(TUBE.w / 2, TUBE.h * 0.56);
    ctx.scale(0.62, 1);
    ctx.fillStyle = paint.glow[t.segC[0]];
    ctx.fillRect(-GLOW_R, -GLOW_R, GLOW_R * 2, GLOW_R * 2);
    ctx.restore();
  }

  if (t.segN) {
    ctx.save();
    ctx.clip(paint.cavity);
    // Gravity in the tube's own coords, swung a little by the slosh: every level line is perpendicular to it.
    const a = t.angle + t.phi, gx = Math.sin(a), gy = Math.cos(a), ux = -gy, uy = gx;
    const cx = (TUBE.left + TUBE.right) / 2, cy = TUBE.h / 2, tc = cx * ux + cy * uy, B = 700;
    let lower = 1e5, cum = 0, hTop = 0;
    for (let k = 0; k < t.segN; k++) {
      cum += t.segV[k];
      const upper = levelFor(gx, gy, cum * UNIT_AREA);
      ctx.beginPath();
      ctx.moveTo(gx * lower + ux * (tc - B), gy * lower + uy * (tc - B));
      ctx.lineTo(gx * lower + ux * (tc + B), gy * lower + uy * (tc + B));
      ctx.lineTo(gx * upper + ux * (tc + B), gy * upper + uy * (tc + B));
      ctx.lineTo(gx * upper + ux * (tc - B), gy * upper + uy * (tc - B));
      ctx.closePath();
      ctx.fillStyle = paint.fill[t.segC[k]];
      ctx.fill();
      if (k > 0) {
        // A faint seam where one chemical rests on another.
        ctx.strokeStyle = 'rgba(30, 10, 40, 0.22)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(gx * lower + ux * (tc - B), gy * lower + uy * (tc - B)); ctx.lineTo(gx * lower + ux * (tc + B), gy * lower + uy * (tc + B)); ctx.stroke();
      }
      lower = upper; hTop = upper;
    }
    // The surface catches the light.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(gx * hTop + ux * (tc - B), gy * hTop + uy * (tc - B)); ctx.lineTo(gx * hTop + ux * (tc + B), gy * hTop + uy * (tc + B)); ctx.stroke();
    // Bubbles rising after a tube is finished.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'; ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; ctx.lineWidth = 2.5;
    for (const b of sim.bubbles) {
      if (!b.on || b.tube !== i) continue;
      const x = b.x + Math.sin(b.wob) * 6;
      ctx.globalAlpha = Math.min(1, b.life);
      ctx.beginPath(); ctx.arc(x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.28, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  // The glass on top: its translucent body lets the liquid show through, with highlights over it.
  if (paint.img.complete) ctx.drawImage(paint.img, 0, 0, TUBE.w, TUBE.h);
  ctx.restore();
}

/** The falling stream: it narrows as it speeds up (same flow, faster fall). */
function drawStream(ctx: CanvasRenderingContext2D, sim: TubesSim) {
  const p = sim.p, L = sim.layout, s = sim.tubes[p.from];
  const x = s.px, y0 = s.py;
  const top = y0 + p.tailD, bot = y0 + p.headD;
  if (bot - top < 1) return;
  const w0 = 0.085 * (TUBE.right - TUBE.left) * L.k, v0 = 0.6 * L.tubeH, G = (9.8 / 0.15) * L.tubeH;
  const width = (y: number) => w0 * Math.sqrt(v0 / Math.sqrt(v0 * v0 + 2 * G * Math.max(0, y - y0)));
  const N = 7;
  ctx.beginPath();
  for (let k = 0; k <= N; k++) { const y = top + ((bot - top) * k) / N; ctx.lineTo(x - width(y) / 2, y); }
  for (let k = N; k >= 0; k--) { const y = top + ((bot - top) * k) / N; ctx.lineTo(x + width(y) / 2, y); }
  ctx.closePath();
  ctx.fillStyle = COLOURS[p.c].base;
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(x - width(top) * 0.25, top, width(bot) * 0.22, bot - top);
}

/**
 * Chemical Tubes (Europe): sort three leaking chemicals so every tube holds just one.
 * Tap a tube to lift it, tap another to pour. Three levels, more mixed each time.
 */
export function ChemicalTubes({ onFinish }: GameProps) {
  const { finish, done } = useOnce(onFinish);
  // `finish` is a new function every render (the timer re-renders 10× a second): read it through a ref,
  // so the wait before the next level isn't restarted on every tick.
  const finishRef = useRef(finish);
  finishRef.current = finish;
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const paint = useRef<Paint | null>(null);
  const dpr = useRef(1);
  const [level, setLevel] = useState(0);
  const [ui, setUi] = useState({ moves: 0, busy: false, canUndo: false, canRestart: false, sel: null as number | null, par: 0 });
  const [banner, setBanner] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const par = useRef(0);

  const simRef = useRef<TubesSim | null>(null);
  if (!simRef.current) {
    simRef.current = new TubesSim({
      change: () => {
        const s = simRef.current!;
        setUi({ moves: s.moves, busy: s.busy, canUndo: !s.busy && s.history.length > 0, canRestart: !s.busy && s.history.length > 0, sel: s.sel, par: par.current });
        setStatus(s.board.map((t, i) => `Tube ${i + 1}: ${t.length ? t.map((c) => COLOURS[c].name).join(', ') : 'empty'}`).join('. ') + (s.sel !== null ? `. Tube ${s.sel + 1} lifted.` : ''));
      },
      solved: () => setLevelWon(true),
    });
  }
  const sim = simRef.current;
  const [levelWon, setLevelWon] = useState(false);

  const startLevel = useCallback((l: number) => {
    const g = generate(l);
    par.current = g.par;
    simRef.current!.load(g.board);
  }, []);
  useEffect(() => { startLevel(0); }, [startLevel]);

  // A level is sorted: celebrate, then the next level, or the win after the third. Runs once per level.
  useEffect(() => {
    if (!levelWon) return;
    const last = level >= LEVELS.length - 1;
    setBanner(last ? 'All chemicals sorted!' : `Level ${level + 1} sorted!`);
    const id = setTimeout(() => {
      if (last) {
        const s = simRef.current!;
        const helps = s.undos + s.restarts;
        finishRef.current(true, helps === 0 ? 10 : helps <= 3 ? 5 : 0);
      } else {
        setBanner(null); setLevelWon(false); setLevel(level + 1); startLevel(level + 1);
      }
    }, last ? 2200 : 1700);
    return () => clearTimeout(id);
  }, [levelWon, level, startLevel]);

  const allDone = levelWon && level >= LEVELS.length - 1;
  const left = useCountdown(TIME, () => { if (!done.current) finish(false); }, !allDone);

  // Canvas size follows its box (and the screen's pixel density); only re-laid out on resize.
  useEffect(() => {
    const el = wrap.current, cv = canvas.current;
    if (!el || !cv) return;
    const img = new Image();
    img.src = `${ART}/tube.png`;
    const fit = () => {
      const r = el.getBoundingClientRect();
      dpr.current = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr.current); cv.height = Math.round(r.height * dpr.current);
      simRef.current!.setLayout(makeLayout(r.width, r.height));
      const ctx = cv.getContext('2d');
      if (ctx) paint.current = makePaint(ctx, img);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLoop((dt) => {
    sim.update(dt);
    const cv = canvas.current, pt = paint.current;
    const ctx = cv?.getContext('2d');
    if (ctx && pt) draw(ctx, sim, pt, dpr.current);
  });

  const tapAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left) / r.width) * sim.tubes.length);
    sim.tap(i);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 4) { e.preventDefault(); simRef.current!.tap(n - 1); }
      else if (e.key === 'Escape' && simRef.current!.sel !== null) simRef.current!.tap(simRef.current!.sel);
      else if (e.key.toLowerCase() === 'u') simRef.current!.undo();
      else if (e.key.toLowerCase() === 'r') simRef.current!.restart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="mg mg--tubes">
      {/* Each sorted level clears the poisoned ruins a little more. */}
      <BackdropFade src={`${ART}/ruins-bloom.jpg`} amount={(level + (levelWon ? 1 : 0)) / LEVELS.length} />
      <div className="mg__stats">
        <span>🧪 Level {level + 1}/{LEVELS.length}</span>
        <span>Moves {ui.moves}<small className="tubes__par"> · best {ui.par}</small></span>
        <span className="tubes__tools">
          <button className="btn btn--sm btn--ghost" disabled={!ui.canUndo} onClick={() => sim.undo()} title="Undo (U)">↶ Undo</button>
          <button className="btn btn--sm btn--ghost" disabled={!ui.canRestart} onClick={() => sim.restart()} title="Restart (R)">⟲ Restart</button>
        </span>
      </div>
      <Timer left={left} total={TIME} />
      <div className="tubes" ref={wrap}>
        <canvas
          ref={canvas}
          className="tubes__canvas"
          onPointerDown={tapAt}
          role="application"
          aria-label="Four test tubes. Press 1 to 4 to lift a tube, then another number to pour into it. U to undo, R to restart."
        />
        {banner && <div className="tubes__banner" role="status">{banner}</div>}
      </div>
      <p className="sr-only" aria-live="polite">{status}</p>
    </div>
  );
}
