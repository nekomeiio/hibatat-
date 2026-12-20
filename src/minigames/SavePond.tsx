import { memo, useEffect, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { isTyping, useLoop, useOnce } from './kit';
import { Timer, useCountdown } from './useCountdown';
import { MAX_MISSES, PondGame, RIG, Rig, pickWord } from './pondLogic';

const ART = '/games/asia/pond';
const TIME = 90;
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

/* ---------- where the art sits in the 1000 × 900 world ---------- */
// crane.webp is 900 × 693; its cable leaves the lower pulley at (822, 232)
const CRANE = { w: 560, h: 560 * 693 / 900, x: RIG.pivotX - 822 * 560 / 900, y: RIG.pivotY - 232 * 560 / 900 };
// pond.webp / pond-dirty.webp are 1100 × 523; the water's middle is at (577, 308)
const POND_K = 760 / 1100;
const POND = { w: 760, h: 523 * POND_K, x: RIG.pivotX - 577 * POND_K, y: RIG.surfaceY - 308 * POND_K };
const WATER = { cx: RIG.pivotX, cy: RIG.surfaceY + 10, rx: 270, ry: 118 };
// bg.webp 1600 × 900: the top of its grassy ledge (sx, sy) sits where the crane's feet touch down (wx, wy)
const GROUND = { sx: 470, sy: 470, wx: RIG.pivotX - 822 * 560 / 900 + 560 * 0.33, wy: RIG.pivotY + (693 - 232) * 560 / 900 - 6, scale: 1 };
// hook.webp 260 × 496: cable at (100, 35), hanging point (130, 430)
const HOOK_K = (RIG.hookHang) / (430 - 35);
const HOOK = { w: 260 * HOOK_K, h: 496 * HOOK_K, ax: 115 * HOOK_K, ay: 35 * HOOK_K };
// load.webp 520 × 580: its loop at (257, 25)
const LOAD_K = RIG.loadH / 580;
const LOAD = { w: 520 * LOAD_K, h: RIG.loadH, ax: 257 * LOAD_K, ay: 25 * LOAD_K };

/* ---------- the remembered last word, so a replay never gets the same one ---------- */
const LAST_KEY = 'hibatat.savePond.last';
let lastWord: string | null = null;
function nextWord() {
  try { lastWord = lastWord ?? localStorage.getItem(LAST_KEY); } catch { /* private mode */ }
  const e = pickWord(lastWord);
  lastWord = e.word;
  try { localStorage.setItem(LAST_KEY, e.word); } catch { /* ignore */ }
  return e;
}

/* ---------- art ---------- */
type ArtName = 'bg' | 'crane' | 'hook' | 'load' | 'pond' | 'pond-dirty' | 'splash' | 'drop';
const NAMES: ArtName[] = ['bg', 'crane', 'hook', 'load', 'pond', 'pond-dirty', 'splash', 'drop'];
type Art = Record<ArtName, HTMLImageElement>;
const ready = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;
/** Decode every picture up front and draw it once off-screen, so the first splash doesn't stall. */
function loadArt(): Art {
  const a = {} as Art;
  const warm = document.createElement('canvas');
  warm.width = warm.height = 2;
  const wx = warm.getContext('2d');
  for (const n of NAMES) {
    const i = new Image();
    i.src = `${ART}/${n}.webp`;
    i.decode().then(() => wx?.drawImage(i, 0, 0, 2, 2)).catch(() => { /* drawn when it arrives */ });
    a[n] = i;
  }
  return a;
}

/* ---------- pooled particles and ripples ---------- */
interface Part { on: boolean; kind: 0 | 1; x: number; y: number; vx: number; vy: number; floor: number; life: number; max: number; s: number }
interface Ring { on: boolean; x: number; y: number; r: number; grow: number; life: number; max: number; a: number; w: number }
const POOL = 160, RINGS = 28;

interface Scene {
  game: PondGame;
  rig: Rig;
  parts: Part[];
  rings: Ring[];
  idleT: number;
  sparkT: number;
  pollute: number;          // 0 clean → 1 polluted
  impact: { x: number; y: number };
  wonAt: number;
  lostAt: number;
  splashT: number;          // the splash sprite's age (−1 = none)
  dirty: HTMLCanvasElement | null;
}

function emitDrop(sc: Scene, x: number, y: number, vx: number, vy: number, s: number, floor: number) {
  const p = sc.parts.find((q) => !q.on);
  if (!p) return;
  p.on = true; p.kind = 0; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.s = s; p.floor = floor; p.life = 0; p.max = 3;
}
function emitSpark(sc: Scene, x: number, y: number, s: number, max: number) {
  const p = sc.parts.find((q) => !q.on);
  if (!p) return;
  p.on = true; p.kind = 1; p.x = x; p.y = y; p.vx = 0; p.vy = -8; p.s = s; p.floor = 0; p.life = 0; p.max = max;
}
function ring(sc: Scene, x: number, y: number, r: number, grow: number, max: number, a: number, w: number) {
  const q = sc.rings.find((k) => !k.on);
  if (!q) return;
  q.on = true; q.x = x; q.y = y; q.r = r; q.grow = grow; q.life = 0; q.max = max; q.a = a; q.w = w;
}
/** A random point on the open water (inside the pond's ellipse, away from the rocks). */
function onWater(f = 0.8) {
  const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * f;
  return { x: WATER.cx + Math.cos(a) * WATER.rx * d, y: WATER.cy + Math.sin(a) * WATER.ry * d };
}

const PondTimer = memo(function PondTimer({ running, onEnd }: { running: boolean; onEnd: () => void }) {
  const left = useCountdown(TIME, onEnd, running);
  return <Timer left={left} total={TIME} />;
});

export function SavePond({ onFinish }: GameProps) {
  const { done, finish } = useOnce(onFinish);
  const finishRef = useRef(finish);
  finishRef.current = finish;
  const [sc] = useState<Scene>(() => ({
    game: new PondGame(nextWord()),
    rig: new Rig(),
    parts: Array.from({ length: POOL }, () => ({ on: false, kind: 0 as const, x: 0, y: 0, vx: 0, vy: 0, floor: 0, life: 0, max: 1, s: 1 })),
    rings: Array.from({ length: RINGS }, () => ({ on: false, x: 0, y: 0, r: 0, grow: 0, life: 0, max: 1, a: 0, w: 1 })),
    idleT: 0.4, sparkT: 0, pollute: 0, impact: { x: RIG.pivotX, y: RIG.surfaceY }, wonAt: -1, lostAt: -1, splashT: -1, dirty: null,
  }));
  const { game, rig } = sc;
  const [, setTick] = useState(0);
  const rerender = () => setTick((n) => n + 1);
  const [over, setOver] = useState<null | 'won' | 'lost'>(null);
  const [status, setStatus] = useState('');
  const [again, setAgain] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState<string | null>(null);
  const started = useRef(performance.now());
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const art = useRef<Art | null>(null);
  const fit = useRef({ k: 1, ox: 0, oy: 0, dpr: 1, W: 1, H: 1 });

  useEffect(() => {
    game.ev.win = () => {
      sc.wonAt = rig.time;
      rig.lift();
      setOver('won');
      setStatus(`You guessed ${game.word}! The crane lifts the garbage away — the pond is saved.`);
    };
    game.ev.lose = (why) => {
      sc.lostAt = rig.time;
      if (why === 'time') rig.dropAll();
      setOver('lost');
      setStatus(`${why === 'time' ? 'Out of time' : 'Four wrong letters'} — the garbage falls into the pond. The word was ${game.word}.`);
    };
    rig.ev.splash = (x, y, speed) => {
      sc.impact = { x, y };
      sc.splashT = 0;
      const n = 46, power = Math.min(1.25, 0.55 + speed / 1600);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.1, v = (300 + Math.random() * 620) * power;
        emitDrop(sc, x + (Math.random() - 0.5) * 70, y - 10, Math.cos(a) * v, Math.sin(a) * v, 9 + Math.random() * 15, y + (Math.random() - 0.3) * 90);
      }
      ring(sc, x, y + 6, 40, 260, 1.6, 0.85, 6);
      ring(sc, x, y + 6, 20, 190, 2.0, 0.7, 4);
      ring(sc, x, y + 6, 10, 130, 2.4, 0.55, 3);
    };
    return () => { game.ev = {}; rig.ev = {}; };
  }, [game, rig, sc]);

  // Canvas follows its box and the screen's pixel density.
  useEffect(() => {
    const el = wrap.current, cv = canvas.current;
    if (!el || !cv) return;
    art.current = loadArt();
    // the layer the pollution spreads on, made now rather than mid-splash
    const dirty = art.current['pond-dirty'];
    const makeDirty = () => { const d = document.createElement('canvas'); d.width = dirty.naturalWidth; d.height = dirty.naturalHeight; d.getContext('2d'); sc.dirty = d; };
    if (ready(dirty)) makeDirty(); else dirty.addEventListener('load', makeDirty, { once: true });
    const resize = () => {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
      // fit the action (crane + pond) and let the backdrop fill the rest
      const k = Math.min(r.width / RIG.w, r.height / RIG.h);
      fit.current = { k, ox: (r.width - RIG.w * k) / 2, oy: (r.height - RIG.h * k) / 2, dpr, W: r.width, H: r.height };
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sc]);

  /* ---------- guessing ---------- */
  const guess = (key: string) => {
    if (game.over || done.current) return;
    const c = key.toUpperCase();
    const r = game.guess(c);
    if (r === 'ignored') return;
    if (r === 'repeat') {
      setAgain(c);
      setStatus(`You already tried ${c}.`);
      window.setTimeout(() => setAgain((v) => (v === c ? null : v)), 600);
      return;
    }
    if (r === 'miss') {
      rig.lower();
      setShakeKey(c);
      window.setTimeout(() => setShakeKey((v) => (v === c ? null : v)), 450);
      if (!game.over) setStatus(`No ${c}. The crane drops lower — ${game.left} mistake${game.left === 1 ? '' : 's'} left.`);
    } else if (r === 'hit' && !game.over) {
      const n = [...game.word].filter((x) => x === c).length;
      setStatus(`Yes! ${n > 1 ? `${n} ${c}s` : `One ${c}`}.`);
    }
    rerender();
  };
  const guessRef = useRef(guess);
  guessRef.current = guess;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); guessRef.current(e.key); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onTimeUp = () => { game.timeUp(); };

  /* ---------- frame ---------- */
  useLoop((dt) => {
    rig.update(dt);
    const t = rig.time;

    // report once the scene has played out
    if (!done.current) {
      if (game.over === 'won' && (rig.awayAt > 0 && t - rig.awayAt > 2.6)) {
        const used = (performance.now() - started.current) / 1000;
        finishRef.current(true, used <= 40 ? 10 : used <= 60 ? 5 : 0);
      } else if (game.over === 'lost' && ((rig.splashAt > 0 && t - rig.splashAt > 3.2) || t - sc.lostAt > 7)) {
        finishRef.current(false);
      }
    }

    // water: idle ripples, win sparkle, pollution spreading
    sc.idleT -= dt;
    if (sc.idleT <= 0) {
      const p = onWater(0.75);
      ring(sc, p.x, p.y, 4, 34, 2.4, game.over === 'won' ? 0.5 : 0.28, 2);
      sc.idleT = game.over === 'won' ? 0.35 : 1.4 + Math.random() * 1.2;
    }
    if (game.over === 'won' && t - sc.wonAt < 5) {
      sc.sparkT -= dt;
      while (sc.sparkT <= 0) { const p = onWater(0.85); emitSpark(sc, p.x, p.y, 8 + Math.random() * 14, 0.7 + Math.random() * 0.7); sc.sparkT += 0.035; }
    }
    if (rig.splashAt > 0) sc.pollute = Math.min(1, (t - rig.splashAt) / 2.6);
    if (sc.splashT >= 0) sc.splashT += dt;

    for (const p of sc.parts) {
      if (!p.on) continue;
      p.life += dt;
      if (p.kind === 0) {
        p.vy += RIG.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.vy > 0 && p.y > p.floor) { p.on = false; if (p.s > 13) ring(sc, p.x, p.floor, 2, 50, 0.9, 0.4, 2); }
      } else p.y += p.vy * dt;
      if (p.life >= p.max) p.on = false;
    }
    for (const q of sc.rings) {
      if (!q.on) continue;
      q.life += dt; q.r += q.grow * dt * Math.max(0.15, 1 - q.life / q.max);
      if (q.life >= q.max) q.on = false;
    }
    draw();
  }, true);

  function draw() {
    const cv = canvas.current, ctx = cv?.getContext('2d'), a = art.current;
    if (!cv || !ctx || !a) return;
    const f = fit.current, t = rig.time;
    ctx.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
    ctx.clearRect(0, 0, f.W, f.H);
    // backdrop: pinned so its grassy ledge is always under the crane's feet, scaled up only as
    // much as it takes to still cover the whole field
    if (ready(a.bg)) {
      const bw = a.bg.naturalWidth, bh = a.bg.naturalHeight;
      const ax = f.ox + GROUND.wx * f.k, ay = f.oy + GROUND.wy * f.k;
      const s = Math.max(f.k * GROUND.scale, ax / GROUND.sx, (f.W - ax) / (bw - GROUND.sx), ay / GROUND.sy, (f.H - ay) / (bh - GROUND.sy));
      ctx.drawImage(a.bg, ax - GROUND.sx * s, ay - GROUND.sy * s, bw * s, bh * s);
    }
    ctx.setTransform(f.dpr * f.k, 0, 0, f.dpr * f.k, f.dpr * f.ox, f.dpr * f.oy);

    // crane (drives off to the left when the pond is saved)
    const cx = rig.craneX + rig.flex * 0.35;
    // its shadow on the ground, so it stands rather than floats
    ctx.fillStyle = 'rgba(30, 50, 10, 0.28)';
    ctx.beginPath(); ctx.ellipse(CRANE.x + cx + CRANE.w * 0.33, CRANE.y + CRANE.h - 10, CRANE.w * 0.29, 22, 0, 0, Math.PI * 2); ctx.fill();
    if (ready(a.crane)) ctx.drawImage(a.crane, CRANE.x + cx, CRANE.y, CRANE.w, CRANE.h);

    // pond, then the pollution spreading out from where the garbage landed
    if (ready(a.pond)) ctx.drawImage(a.pond, POND.x, POND.y, POND.w, POND.h);
    if (sc.pollute > 0 && ready(a['pond-dirty'])) {
      if (sc.pollute >= 1) ctx.drawImage(a['pond-dirty'], POND.x, POND.y, POND.w, POND.h);
      else {
        const img = a['pond-dirty'];
        const d = sc.dirty, x = d?.getContext('2d');
        if (d && x) {
          const e = 1 - (1 - sc.pollute) ** 2.2;
          x.setTransform(1, 0, 0, 1, 0, 0);
          x.globalCompositeOperation = 'source-over';
          x.clearRect(0, 0, d.width, d.height);
          const ix = (sc.impact.x - POND.x) / POND_K, iy = (sc.impact.y - POND.y) / POND_K;
          x.setTransform(1, 0, 0, 0.5, ix, iy);
          const R = 60 + e * 1400;
          const gr = x.createRadialGradient(0, 0, 0, 0, 0, R);
          gr.addColorStop(0, `rgba(0,0,0,${Math.min(1, e * 2.2)})`); gr.addColorStop(0.55, `rgba(0,0,0,${Math.min(1, e * 1.4)})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
          x.fillStyle = gr;
          x.fillRect(-R, -R, R * 2, R * 2);
          x.setTransform(1, 0, 0, 1, 0, 0);
          x.globalCompositeOperation = 'source-in';
          x.drawImage(img, 0, 0);
          ctx.drawImage(d, POND.x, POND.y, POND.w, POND.h);
        }
      }
    }

    // ripples on the water
    const pol = sc.pollute;
    const rc = `${Math.round(255 - 120 * pol)}, ${Math.round(255 - 95 * pol)}, ${Math.round(255 - 170 * pol)}`;
    ctx.lineCap = 'round';
    for (const q of sc.rings) {
      if (!q.on) continue;
      const k = q.life / q.max;
      ctx.strokeStyle = `rgba(${rc}, ${(q.a * (1 - k) * (1 - k)).toFixed(3)})`;
      ctx.lineWidth = q.w * (1 - k * 0.6);
      ctx.beginPath(); ctx.ellipse(q.x, q.y, q.r, q.r * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // the load's shadow on the water, darker as it gets closer
    const hp = rig.hangPoint();
    const L = rig.load;
    const loadBottom = L ? L.y + LOAD.h - LOAD.ay : hp.y + LOAD.h - LOAD.ay;
    const lx = L ? L.x : hp.x;
    if (!L || rig.phase === 'falling') {
      const gap = Math.max(0, RIG.surfaceY - loadBottom);
      const s = 1 - Math.min(1, gap / 520);
      ctx.fillStyle = `rgba(10, 40, 50, ${(0.1 + 0.3 * s).toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse(lx, RIG.surfaceY + 8, 50 + 40 * s, (50 + 40 * s) * 0.32, 0, 0, Math.PI * 2); ctx.fill();
    }

    // cable from the pulley to the hook block
    const px = rig.pivotX, py = RIG.pivotY;
    const ex = px + rig.rope * Math.sin(rig.theta), ey = py + rig.rope * Math.cos(rig.theta);
    ctx.strokeStyle = '#2b2b33'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = 'rgba(190, 190, 205, 0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(px - 1, py); ctx.lineTo(ex - 1, ey); ctx.stroke();

    // hook and, while it hangs, the load (they turn together with the cable)
    ctx.save();
    ctx.translate(ex, ey); ctx.rotate(-rig.theta);
    if (!L && ready(a.load)) ctx.drawImage(a.load, -LOAD.ax, RIG.hookHang - LOAD.ay, LOAD.w, LOAD.h);
    if (ready(a.hook)) ctx.drawImage(a.hook, -HOOK.ax, -HOOK.ay, HOOK.w, HOOK.h);
    ctx.restore();

    // the falling / sinking load: in the water only its top shows clearly
    if (L && ready(a.load)) {
      const draw1 = () => { ctx.translate(L.x, L.y); ctx.rotate(L.rot); ctx.drawImage(a.load, -LOAD.ax, -LOAD.ay, LOAD.w, LOAD.h); };
      const line = RIG.surfaceY + 12;
      ctx.save(); ctx.beginPath(); ctx.rect(-2000, -2000, 5000, line + 2000); ctx.clip(); draw1(); ctx.restore();
      if (rig.phase === 'water') {
        const depth = Math.max(0, L.y - (line - 200));
        ctx.save(); ctx.beginPath(); ctx.rect(-2000, line, 5000, 2000); ctx.clip();
        ctx.globalAlpha = Math.max(0, 0.55 - depth / 380);
        draw1(); ctx.restore();
        // a little foam where it meets the water
        ctx.strokeStyle = `rgba(${rc}, 0.5)`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(L.x, line, 70, 16, 0, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.save(); ctx.beginPath(); ctx.rect(-2000, line, 5000, 2000); ctx.clip(); draw1(); ctx.restore();
      }
    }

    // splash burst
    if (sc.splashT >= 0 && sc.splashT < 0.9 && ready(a.splash)) {
      const k = sc.splashT;
      const sy = k < 0.16 ? 0.25 + (k / 0.16) * 0.85 : 1.1 - (k - 0.16) * 0.7;
      const al = k < 0.45 ? 1 : Math.max(0, 1 - (k - 0.45) / 0.45);
      const w = 330, h = w * 460 / 600;
      ctx.save();
      ctx.globalAlpha = al;
      ctx.translate(sc.impact.x, sc.impact.y + 30);
      ctx.scale(0.9 + k * 0.25, sy);
      ctx.drawImage(a.splash, -w / 2, -h * 0.86, w, h);
      ctx.restore();
    }

    // droplets and sparkles
    for (const p of sc.parts) {
      if (!p.on) continue;
      if (p.kind === 0) {
        if (!ready(a.drop)) continue;
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.vy, p.vx) - Math.PI / 2);
        ctx.drawImage(a.drop, -p.s * 0.36, -p.s * 0.5, p.s * 0.72, p.s);
        ctx.restore();
      } else {
        const k = p.life / p.max, s = p.s * Math.sin(Math.PI * k);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(255, 255, 240, ${(0.9 * Math.sin(Math.PI * k)).toFixed(3)})`;
        ctx.translate(p.x, p.y); ctx.rotate(t * 0.8 + p.x);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.18 : s; const a2 = (i * Math.PI) / 4; ctx.lineTo(Math.cos(a2) * r, Math.sin(a2) * r); }
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }

  const misses = game.misses.length;
  const word = [...game.word];
  return (
    <div className={`mg mg--pond ${over === 'won' ? 'is-won' : over === 'lost' ? 'is-lost' : ''}`}>
      <div className="mg__stats">
        <span className="pond__name">Save the Pond</span>
        <span className="pond__lives" role="img" aria-label={`${MAX_MISSES - misses} of ${MAX_MISSES} mistakes left`}>
          {Array.from({ length: MAX_MISSES }, (_, i) => (
            <img key={i} src={`${ART}/${i < MAX_MISSES - misses ? 'bag' : 'mistake'}.webp`} alt="" className={i < MAX_MISSES - misses ? '' : 'is-used'} draggable={false} />
          ))}
        </span>
        <span className="pond__keys">Type or tap a letter</span>
      </div>
      <PondTimer running={!over} onEnd={onTimeUp} />
      <div className="pond__body">
        <div className="pond__field" ref={wrap}>
          <canvas ref={canvas} className="pond__canvas" role="img" aria-label={`A crane holds a net of garbage over a clean pond. ${MAX_MISSES - misses} mistakes left before it drops.`} />
        </div>
        <div className="pond__side">
          <div className="pond__plank">
            <div className="pond__word" style={{ ['--n' as string]: word.length }} aria-label={`The word: ${word.map((c, i) => (game.shown(i) ? c : 'blank')).join(', ')}`}>
              {word.map((c, i) => {
                const show = game.shown(i), reveal = !show && over === 'lost';
                return (
                  <span key={i} className={`pond__box ${show ? 'is-on' : ''} ${reveal ? 'is-answer' : ''}`}>
                    {(show || reveal) && <b>{c}</b>}
                  </span>
                );
              })}
            </div>
          </div>
          {over ? (
            <div className={`pond__banner ${over === 'lost' ? 'is-lost' : ''}`} role="status">
              <span>{over === 'won' ? 'Pond saved! 🌿' : 'The pond is polluted'}</span>
            </div>
          ) : (
            <div className="pond__hint"><span>{game.hint}</span></div>
          )}
          <div className="pond__kb" aria-label="Letters">
            {ROWS.map((row) => (
              <div key={row} className="pond__row">
                {[...row].map((c) => {
                  const used = game.guessed.has(c), hit = used && game.word.includes(c);
                  const cls = `pond__key ${hit ? 'is-hit' : used ? 'is-miss' : ''} ${again === c ? 'is-again' : ''} ${shakeKey === c ? 'is-shake' : ''}`;
                  return (
                    <button
                      key={c}
                      type="button"
                      className={cls}
                      onClick={() => guess(c)}
                      aria-disabled={used || !!over}
                      aria-label={`${c}${hit ? ', in the word' : used ? ', not in the word' : ''}`}
                    >
                      <i className="pond__cap" style={{ backgroundImage: `url(${ART}/${hit ? 'key-good' : `key-${c}`}.webp)` }} aria-hidden />
                      <span className={hit ? '' : 'sr-only'}>{c}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{status}</p>
    </div>
  );
}
