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

/** Tracks which keys are held, and calls `onPress` for fresh presses. */
export function useKeys(onPress?: (key: string) => void) {
  const held = useRef(new Set<string>());
  const press = useRef(onPress);
  press.current = onPress;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
      if (!held.current.has(e.key)) press.current?.(e.key);
      held.current.add(e.key);
    };
    const up = (e: KeyboardEvent) => held.current.delete(e.key);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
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

/** Converts a pointer event to SVG viewBox coordinates. */
export const svgPoint = (e: { clientX: number; clientY: number; currentTarget: Element }, vw: number, vh: number) => {
  const r = (e.currentTarget as Element).getBoundingClientRect();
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
  return (
    <div className="pad">
      {keys.map((k) => <button key={k} className="btn btn--sm" onPointerDown={(e) => { e.preventDefault(); onDir(k); }}>{label[k] ?? k}</button>)}
    </div>
  );
}
