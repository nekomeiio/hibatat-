import { useEffect, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { isTyping, normKey, useLoop, useOnce } from './kit';
import { Timer, useCountdown } from './useCountdown';
import { FINAL, N, STAGES, type Dir } from './gardenLogic';
import { FRAME, GardenSim, MAX_UNDOS, PARTICLE_KINDS, cellPoint, type TileView } from './gardenSim';

const ART = '/games/oceania/garden';
const TIME = 120;
/** Room around the frame for bursts and the win shower to fly into (frame pixels). */
const MARGIN = 46;
/** Tiles are drawn at one scale for every stage, so bigger plants really look bigger. */
const TILE_SRC_W = 232;
const TILE_W = 97;                      // frame px: the raised tile sits just over its recessed cell
const TK = TILE_W / TILE_SRC_W;
const BODY = 0.875;                     // tile body height ÷ width (the plant may poke out above it)
const SOIL = 0.7;                       // where the soil line sits down the body: the plant sways above it

interface Paint { frame: HTMLImageElement; tiles: HTMLImageElement[]; parts: HTMLImageElement[]; glow: CanvasGradient }
const load = (src: string) => { const i = new Image(); i.src = src; return i; };
function makePaint(ctx: CanvasRenderingContext2D): Paint {
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 90);
  glow.addColorStop(0, 'rgba(255, 236, 140, 0.95)'); glow.addColorStop(0.5, 'rgba(255, 200, 80, 0.4)'); glow.addColorStop(1, 'rgba(255, 200, 80, 0)');
  return {
    frame: load(`${ART}/frame.png`),
    tiles: Array.from({ length: FINAL }, (_, i) => load(`${ART}/tile-${i + 1}.png`)),
    parts: Array.from({ length: PARTICLE_KINDS }, (_, i) => load(i < 7 ? `${ART}/leaf-${i}.png` : `${ART}/petal-flower.png`)),
    glow,
  };
}

const order: TileView[] = [];
const pt = { x: 0, y: 0 };
/** One frame. Reads the simulation, never changes it. */
function draw(ctx: CanvasRenderingContext2D, sim: GardenSim, paint: Paint, k: number, ox: number, oy: number, dpr: number, W: number, H: number) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
  if (paint.frame.complete) ctx.drawImage(paint.frame, 0, 0, FRAME.w, FRAME.h);

  // Back rows first, so a tall plant overlaps the tile behind it; merging halves under the rest.
  order.length = 0;
  for (const t of sim.tiles) if (t.alive) order.push(t);
  order.sort((a, b) => (a.dying === b.dying ? a.row - b.row : a.dying ? -1 : 1));
  const pulse = sim.over === 'won' ? 1 + 0.07 * Math.sin(sim.time * 7) : 1;
  for (const t of order) {
    if (t.delay > 0) continue;
    const img = paint.tiles[t.stage - 1];
    if (!img.complete || t.scale <= 0.01) continue;
    cellPoint(t.col, t.row, pt);
    const w = img.width * TK, h = img.height * TK, bodyH = TILE_W * BODY;
    const bottom = pt.y + bodyH / 2;                          // anchor every tile by its base
    const s = t.scale * (t.stage === FINAL ? pulse : 1);
    ctx.save();
    ctx.translate(pt.x, bottom - bodyH / 2);
    if (t.stage === FINAL && sim.over === 'won') { ctx.globalAlpha = 0.6 + 0.4 * Math.sin(sim.time * 7) ** 2; ctx.fillStyle = paint.glow; ctx.fillRect(-90, -90, 180, 180); ctx.globalAlpha = 1; }
    ctx.scale(s, s);
    ctx.translate(0, bodyH / 2);                              // origin: bottom centre of the tile
    const x = -w / 2, y = -h, soil = -bodyH * (1 - SOIL);
    if (Math.abs(t.rot) < 0.002) ctx.drawImage(img, x, y, w, h);
    else {
      // The soil and tile stay put; everything above the soil line leans with the sway.
      ctx.save(); ctx.beginPath(); ctx.rect(x - 4, soil, w + 8, -soil + 2); ctx.clip(); ctx.drawImage(img, x, y, w, h); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(x - 40, y - 20, w + 80, soil - y + 20.5); ctx.clip();
      ctx.translate(0, soil); ctx.transform(1, 0, -t.rot, 1, 0, 0); ctx.translate(0, -soil);
      ctx.drawImage(img, x, y, w, h); ctx.restore();
    }
    ctx.restore();
  }

  if (sim.dim > 0) {
    // Darken only what's drawn (the board and its plants), not the empty corners around the frame.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(28, 34, 24, ${sim.dim})`; ctx.fillRect(-MARGIN, -MARGIN, FRAME.w + 2 * MARGIN, FRAME.h + 2 * MARGIN);
    ctx.globalCompositeOperation = 'source-over';
  }

  for (const p of sim.particles) {
    if (!p.on) continue;
    const img = paint.parts[p.kind];
    if (!img.complete) continue;
    const a = Math.min(1, p.life / Math.min(0.5, p.max)), sz = p.size, ar = img.height / img.width;
    ctx.globalAlpha = a;
    ctx.setTransform(dpr * k * Math.cos(p.rot), dpr * k * Math.sin(p.rot), -dpr * k * Math.sin(p.rot), dpr * k * Math.cos(p.rot), dpr * (ox + p.x * k), dpr * (oy + p.y * k));
    ctx.drawImage(img, -sz / 2, (-sz * ar) / 2, sz, sz * ar);
  }
  ctx.globalAlpha = 1;
}

const KEY_DIR: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

/**
 * Grow the Garden (Oceania): 2048 with plants. Slide the board; two equal plants grow into the next stage.
 * Grow the tomato plant to win; a full board with no matches, or the timer, loses.
 */
export function GrowGarden({ onFinish, onLeave }: GameProps) {
  const { finish, done } = useOnce(onFinish);
  const finishRef = useRef(finish);      // `finish` changes every render (the timer ticks): keep the end delay steady
  finishRef.current = finish;
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const paint = useRef<Paint | null>(null);
  const view = useRef({ k: 1, ox: 0, oy: 0, dpr: 1, W: 0, H: 0 });
  const restarts = useRef(0);
  const [ui, setUi] = useState({ score: 0, undos: MAX_UNDOS, canUndo: false, canRestart: false, best: 1 });
  const [outcome, setOutcome] = useState<null | 'won' | 'lost' | 'time'>(null);
  const [status, setStatus] = useState('');
  const [confirmHome, setConfirmHome] = useState(false);

  const simRef = useRef<GardenSim | null>(null);
  if (!simRef.current) {
    simRef.current = new GardenSim({
      change: () => {
        const s = simRef.current!;
        const best = Math.max(1, ...s.grid);
        setUi({ score: s.score, undos: s.undosLeft, canUndo: !s.busy && !s.over && s.history.length > 0 && s.undosLeft > 0, canRestart: !s.busy && !s.over, best });
        const rows = Array.from({ length: N }, (_, r) => `Row ${r + 1}: ${s.grid.slice(r * N, r * N + N).map((v) => (v ? STAGES[v - 1] : 'empty')).join(', ')}`);
        setStatus(`Score ${s.score}. ${rows.join('. ')}.`);
      },
      win: () => setOutcome('won'),
      lose: () => setOutcome((o) => o ?? 'lost'),
    });
  }
  const sim = simRef.current;
  useEffect(() => { simRef.current!.reset(); }, []);

  // The end: let the celebration (or the wilt) play, then report. Once.
  useEffect(() => {
    if (!outcome) return;
    const id = setTimeout(() => {
      if (outcome === 'won') finishRef.current(true, simRef.current!.undosUsed + restarts.current === 0 ? 10 : 0);
      else finishRef.current(false);
    }, outcome === 'won' ? 2800 : 1900);
    return () => clearTimeout(id);
  }, [outcome]);

  const left = useCountdown(TIME, () => { if (!done.current) { setOutcome('time'); simRef.current!.stop(); } }, !outcome);

  // The canvas follows its box and the screen's pixel density; the frame is fitted inside with room around it.
  useEffect(() => {
    const el = wrap.current, cv = canvas.current;
    if (!el || !cv) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      const k = Math.min(r.width / (FRAME.w + 2 * MARGIN), r.height / (FRAME.h + 2 * MARGIN));
      view.current = { k, ox: (r.width - FRAME.w * k) / 2, oy: (r.height - FRAME.h * k) / 2, dpr, W: r.width, H: r.height };
      const ctx = cv.getContext('2d');
      if (ctx && !paint.current) paint.current = makePaint(ctx);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLoop((dt) => {
    sim.update(dt);
    const ctx = canvas.current?.getContext('2d'), p = paint.current, v = view.current;
    if (ctx && p) draw(ctx, sim, p, v.k, v.ox, v.oy, v.dpr, v.W, v.H);
  });

  const restart = () => { const s = simRef.current!; if (s.busy || s.over) return; restarts.current++; s.reset(); };
  const undo = () => { simRef.current!.undo(); };

  // Keyboard: arrows / WASD slide, U undoes, R restarts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const d = KEY_DIR[normKey(e.key)];
      if (d) { e.preventDefault(); simRef.current!.move(d); return; }
      if (e.key.toLowerCase() === 'u') undo();
      else if (e.key.toLowerCase() === 'r') restart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Swipe: the move happens as soon as the finger has travelled far enough, one move per stroke.
  const swipe = useRef<{ x: number; y: number; id: number; used: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => { swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId, used: false }; e.currentTarget.setPointerCapture(e.pointerId); };
  const onMove = (e: React.PointerEvent) => {
    const s = swipe.current;
    if (!s || s.used || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    s.used = true;
    sim.move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  };
  const onUp = () => { swipe.current = null; };

  const banner = outcome === 'won' ? 'The tomatoes are ripe! 🍅' : outcome === 'lost' ? 'No room left to grow…' : outcome === 'time' ? 'Out of time…' : null;

  return (
    <div className="mg mg--garden">
      <div className="garden__bar">
        <button
          className="garden__btn"
          onClick={() => (confirmHome || !onLeave ? onLeave?.() : setConfirmHome(true))}
          onBlur={() => setConfirmHome(false)}
          title={confirmHome ? 'Press again to give up (−💚)' : 'Home'}
          aria-label={confirmHome ? 'Press again to give up and lose a heart' : 'Home'}
        >
          <img src={`${ART}/btn-home.png`} alt="" draggable={false} />
          {confirmHome && <span className="garden__confirm">Give up? Tap again (−💚)</span>}
        </button>
        <div className="garden__sign" aria-label={`Score ${ui.score}`}>
          <img className="garden__sign-bg" src={`${ART}/sign.png`} alt="" draggable={false} />
          <span className="garden__score"><img src={`${ART}/leaf-2.png`} alt="" draggable={false} />{ui.score}</span>
        </div>
        <span className="garden__tools">
          <button className="garden__btn" disabled={!ui.canRestart} onClick={restart} title="Restart (R)" aria-label="Restart">
            <img src={`${ART}/btn-restart.png`} alt="" draggable={false} />
          </button>
          <button className="garden__btn" disabled={!ui.canUndo} onClick={undo} title={`Undo (U), ${ui.undos} left`} aria-label={`Undo, ${ui.undos} left`}>
            <img src={`${ART}/btn-undo.png`} alt="" draggable={false} />
            <b className="garden__badge">{ui.undos}</b>
          </button>
        </span>
      </div>
      <Timer left={left} total={TIME} />
      <div className="garden" ref={wrap} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <canvas
          ref={canvas}
          className="garden__canvas"
          role="application"
          aria-label="Garden board, 4 by 4. Use the arrow keys or swipe to slide the plants. U to undo, R to restart."
        />
        {banner && <div className={`garden__banner ${outcome === 'won' ? '' : 'is-sad'}`} role="status">{banner}</div>}
      </div>
      <p className="garden__hint">Swipe to slide the plants. Match two of the same to help them grow.</p>
      <p className="sr-only" aria-live="polite">{status}</p>
    </div>
  );
}
