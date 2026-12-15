import { useEffect, useRef, useState } from 'react';

/** Calls `fn(dtSeconds)` every animation frame while `running`. dt is clamped so a background tab can't teleport things. */
export function useLoop(fn: (dt: number) => void, running = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!running) return;
    let last = performance.now(), raf = 0;
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      ref.current(dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);
}

/** WASD steer like the arrow keys, so either hand position works in every game. */
const KEY_ALIAS: Record<string, string> = { w: 'ArrowUp', a: 'ArrowLeft', s: 'ArrowDown', d: 'ArrowRight', Spacebar: ' ' };
export const normKey = (k: string) => KEY_ALIAS[k.length === 1 ? k.toLowerCase() : k] ?? k;
/** Typing in the chat (or any field) must never steer the game. */
export const isTyping = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
};

/**
 * Tracks which keys are held, and calls `onPress` for every fresh press (not auto-repeat).
 * A press always counts, even if a key-up was missed (switching windows, ⌘-shortcuts), and the
 * held set clears whenever the window loses focus — so no key can get stuck and stop responding.
 */
export function useKeys(onPress?: (key: string) => void) {
  const held = useRef(new Set<string>());
  const press = useRef(onPress);
  press.current = onPress;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = normKey(e.key);
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) press.current?.(k);
      held.current.add(k);
    };
    const up = (e: KeyboardEvent) => held.current.delete(normKey(e.key));
    const clear = () => held.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
    };
  }, []);
  return held;
}

/** Simulated co-op partners: each calls `help(id)` on its own steady rhythm. */
export function usePartners(partners: string[], everyMs: number, help: (id: string) => void, running = true) {
  const ref = useRef(help);
  ref.current = help;
  useEffect(() => {
    if (!running || !partners.length) return;
    const timers = partners.map((id, i) => setInterval(() => ref.current(id), everyMs + i * 450));
    return () => timers.forEach(clearInterval);
  }, [partners, everyMs, running]);
}

/** Guards onFinish so a game can only report once. */
export function useOnce(onFinish: (success: boolean, bonus?: number, share?: number) => void) {
  const done = useRef(false);
  const fn = useRef(onFinish);
  fn.current = onFinish;
  return {
    done,
    finish: (success: boolean, bonus = 0, share?: number) => {
      if (done.current) return;
      done.current = true;
      // Report on the next tick: games may call this from inside a state updater, and the
      // parent must not be updated while a child is rendering.
      setTimeout(() => fn.current(success, bonus, share), 0);
    },
  };
}

/**
 * Converts a pointer event to SVG viewBox coordinates. Uses the drawing's real on-screen transform,
 * so it stays exact when the SVG is scaled to fit and letterboxed inside its box.
 */
export const svgPoint = (e: { clientX: number; clientY: number; currentTarget: Element }, vw: number, vh: number) => {
  const el = e.currentTarget as SVGGraphicsElement;
  const svg = (el.ownerSVGElement ?? el) as SVGSVGElement;
  const m = svg.getScreenCTM?.();
  if (m) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }
  const r = el.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * vw, y: ((e.clientY - r.top) / r.height) * vh };
};

/** Deterministic-ish random helpers that don't fight React re-renders. */
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pickOne = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

/** A stateful counter of contributions by participant, for co-op shares. */
export function useShares() {
  const [by, setBy] = useState<Record<string, number>>({});
  const add = (who: string, n = 1) => setBy((b) => ({ ...b, [who]: (b[who] ?? 0) + n }));
  const total = Object.values(by).reduce((a, b) => a + b, 0);
  const share = (who = 'me') => (total ? (by[who] ?? 0) / total : 1);
  return { by, add, total, share };
}

/** On-screen arrow pad for touch players; mirrors the arrow keys. */
export function Pad({ onDir, keys = ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'] }: { onDir: (k: string) => void; keys?: string[] }) {
  const label: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ' ': 'Jump' };
  const spoken: Record<string, string> = { ArrowLeft: 'Move left', ArrowRight: 'Move right', ArrowUp: 'Move up', ArrowDown: 'Move down', ' ': 'Jump' };
  return (
    <div className="pad" role="group" aria-label="Movement controls (arrow keys or WASD work too)">
      {/* Pointer presses act at once; keyboard activation (Enter/Space on a focused button) goes through onClick. */}
      {keys.map((k) => <button key={k} className="btn btn--sm" aria-label={spoken[k] ?? k} onPointerDown={(e) => { e.preventDefault(); onDir(k); }} onClick={(e) => { if (e.detail === 0) onDir(k); }}>{label[k] ?? k}</button>)}
    </div>
  );
}

/**
 * A second backdrop over the game's own, faded in by `amount` (0–1) — e.g. a dry scene turning green as you succeed.
 * Step changes ease in gently; pass `live` when `amount` already moves smoothly every frame.
 */
export function BackdropFade({ src, amount, live }: { src: string; amount: number; live?: boolean }) {
  return <div className={`mg__backdrop ${live ? 'mg__backdrop--live' : ''}`} style={{ backgroundImage: `url(${src})`, opacity: Math.max(0, Math.min(1, amount)) }} aria-hidden />;
}
