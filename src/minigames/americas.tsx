import { useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import type { GameProps } from './Shell';
import { rand, useLoop, useOnce, usePartners } from './kit';


// ---------------------------------------------------------------- Whale Cleaning (relaxed, co-op)

/** Each kind of pollution needs its own gesture. Sprites come from the supplied asset sheets. */
type Kind = 'bag' | 'bottle' | 'net' | 'slime';
const ART = '/games/americas';
const SPRITES: Record<Exclude<Kind, 'slime'>, { src: string; w: number }[]> = {
  bag: [{ src: `${ART}/bag-carrier.png`, w: 7 }, { src: `${ART}/bag-crumpled.png`, w: 8 }],
  bottle: [{ src: `${ART}/bottle-water.png`, w: 3.6 }, { src: `${ART}/bottle-plastic.png`, w: 4.6 }, { src: `${ART}/bottle-glass.png`, w: 4.2 }],
  net: [{ src: `${ART}/net-rope.png`, w: 8.5 }],
};
const GESTURE: Record<Kind, { verb: string; hint: string }> = {
  bag: { verb: 'Swipe', hint: 'Swipe it away!' },
  bottle: { verb: 'Tap', hint: 'Just tap it!' },
  net: { verb: 'Pull', hint: 'Drag it out — pull harder!' },
  slime: { verb: 'Scrub', hint: 'Scrub back and forth!' },
};

type Item = { id: number; kind: Kind; src?: string; w: number; x: number; y: number; rot: number; hp: number; leaving?: { dx: number; dy: number; how: 'fly' | 'pop' | 'fade' }; drag?: { dx: number; dy: number } };
type Track = { id: number; x0: number; y0: number; t0: number; lastX: number; dir: number; run: number; moved: number };

/** Slots inside the whale's open mouth (percent of the scene). */
const SLOTS: [number, number][] = [
  [39, 45], [47, 41], [55, 41], [62, 46], [36, 58], [44, 55], [52, 54], [60, 57],
  [40, 69], [48, 66], [56, 67], [63, 70], [45, 79], [53, 79],
];

export function WhaleCleaning({ onFinish, partners }: GameProps) {
  const total = Math.min(SLOTS.length, 10 + partners.length * 3);
  const initial = useMemo<Item[]>(() => {
    const kinds: Kind[] = ['bag', 'bottle', 'net', 'slime'];
    const slots = [...SLOTS].sort(() => Math.random() - 0.5).slice(0, total);
    return slots.map(([x, y], i) => {
      const kind = kinds[i % kinds.length];
      const art = kind === 'slime' ? null : SPRITES[kind][Math.floor(Math.random() * SPRITES[kind].length)];
      return { id: i, kind, src: art?.src, w: art?.w ?? 8, x, y, rot: rand(-25, 25), hp: kind === 'slime' ? 6 : 1 };
    });
  }, [total]);
  const [items, setItems] = useState<Item[]>(initial);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const [hint, setHint] = useState<{ id: number; text: string } | null>(null);
  const [by, setBy] = useState<Record<string, number>>({});
  const track = useRef<Track | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const { finish, done } = useOnce(onFinish);
  const left = items.filter((it) => !it.leaving).length;

  const update = (id: number, fn: (it: Item) => Item) => setItems((all) => all.map((it) => (it.id === id ? fn(it) : it)));
  const say = (id: number, text: string) => { setHint({ id, text }); setTimeout(() => setHint((h) => (h?.id === id && h.text === text ? null : h)), 1200); };

  /** Clear one item (by the player or a partner) and finish once the mouth is clean. */
  const clear = (id: number, who: string, leaving: Item['leaving']) => {
    const it = itemsRef.current.find((x) => x.id === id);
    if (!it || it.leaving || done.current) return;
    update(id, (x) => ({ ...x, leaving, drag: undefined }));
    const tally = { ...by, [who]: (by[who] ?? 0) + 1 };
    setBy(tally);
    setTimeout(() => setItems((all) => all.filter((x) => x.id !== id)), 520);
    const remaining = itemsRef.current.filter((x) => !x.leaving && x.id !== id).length;
    if (remaining === 0) {
      const sum = Object.values(tally).reduce((a, b) => a + b, 0);
      setTimeout(() => finish(true, 0, partners.length ? (tally.me ?? 0) / sum : undefined), 600);
    }
  };

  const onDown = (e: RPE, it: Item) => {
    if (it.leaving || done.current) return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    track.current = { id: it.id, x0: e.clientX, y0: e.clientY, t0: performance.now(), lastX: e.clientX, dir: 0, run: 0, moved: 0 };
  };
  const onMove = (e: RPE, it: Item) => {
    const t = track.current;
    if (!t || t.id !== it.id || it.leaving) return;
    const dx = e.clientX - t.x0, dy = e.clientY - t.y0;
    t.moved = Math.max(t.moved, Math.hypot(dx, dy));
    const scale = 100 / (box.current?.getBoundingClientRect().width || 800);
    if (it.kind === 'bag') {
      // A quick flick sends the bag flying the way you swiped.
      if (Math.hypot(dx, dy) > 60 && performance.now() - t.t0 < 700) {
        track.current = null;
        const n = Math.hypot(dx, dy);
        clear(it.id, 'me', { dx: (dx / n) * 60, dy: (dy / n) * 60, how: 'fly' });
      }
    } else if (it.kind === 'net') {
      // The rope follows your pull with some resistance, then snaps free.
      update(it.id, (x) => ({ ...x, drag: { dx: dx * 0.55 * scale, dy: dy * 0.55 * scale } }));
      if (Math.hypot(dx, dy) > 140) { track.current = null; const n = Math.hypot(dx, dy); clear(it.id, 'me', { dx: (dx / n) * 55, dy: (dy / n) * 55, how: 'fly' }); }
    } else if (it.kind === 'slime') {
      // Each change of direction is one scrub stroke.
      const step = e.clientX - t.lastX;
      if (Math.abs(step) > 2) {
        const d = Math.sign(step);
        t.run += Math.abs(step);
        if (d !== t.dir && t.run > 14) {
          t.dir = d; t.run = 0;
          const hp = it.hp - 1;
          if (hp <= 0) { track.current = null; clear(it.id, 'me', { dx: 0, dy: 0, how: 'fade' }); } else update(it.id, (x) => ({ ...x, hp }));
        }
        t.lastX = e.clientX;
      }
    }
  };
  const onUp = (_e: RPE, it: Item) => {
    const t = track.current;
    track.current = null;
    if (!t || t.id !== it.id || it.leaving) return;
    const quick = performance.now() - t.t0 < 600;
    if (it.kind === 'bottle') {
      if (t.moved < 14 && quick) clear(it.id, 'me', { dx: rand(-8, 8), dy: -40, how: 'pop' });
      else say(it.id, GESTURE.bottle.hint);
    } else if (it.kind === 'net') {
      update(it.id, (x) => ({ ...x, drag: undefined }));
      say(it.id, GESTURE.net.hint);
    } else if (it.kind === 'bag') say(it.id, GESTURE.bag.hint);
    else if (it.kind === 'slime' && t.moved < 14) say(it.id, GESTURE.slime.hint);
  };

  usePartners(partners, 2600, (who) => {
    const stuck = itemsRef.current.filter((x) => !x.leaving);
    if (stuck.length) clear(stuck[Math.floor(Math.random() * stuck.length)].id, who, { dx: rand(-30, 30), dy: -45, how: 'fly' });
  });

  return (
    <div className="mg mg--sea">
      <div className="mg__stats"><span>🐋 {total - left}/{total} cleared</span><span className="small">Free the whale's mouth — every kind of rubbish needs its own move.</span><span>you {by.me ?? 0}</span></div>
      <div className="whale-legend">
        {(Object.keys(GESTURE) as Kind[]).map((k) => (
          <span key={k} className={hint && items.find((x) => x.id === hint.id)?.kind === k ? 'is-hint' : ''}>
            {k === 'slime' ? <i className="slime-dot" /> : <img src={SPRITES[k][0].src} alt="" />}
            <b>{GESTURE[k].verb}</b> {k === 'bag' ? 'bags' : k === 'bottle' ? 'bottles' : k === 'net' ? 'nets' : 'slime'}
          </span>
        ))}
      </div>
      <div className="whale" ref={box} style={{ backgroundImage: `url(${ART}/whale-mouth.jpg)` }}>
        {[...items].sort((a, b) => b.w - a.w).map((it) => {
          const lv = it.leaving;
          const tx = lv ? lv.dx : it.drag?.dx ?? 0, ty = lv ? lv.dy : it.drag?.dy ?? 0;
          const style = {
            left: `${it.x}%`, top: `${it.y}%`, width: `${it.kind === 'slime' ? 9 : it.w}%`,
            transform: `translate(-50%, -50%) translate(${tx}cqw, ${ty}cqw) rotate(${it.rot + (lv?.how === 'fly' ? 160 : 0)}deg) scale(${lv?.how === 'pop' ? 1.4 : 1})`,
            opacity: lv ? 0 : it.kind === 'slime' ? 0.35 + (it.hp / 6) * 0.65 : 1,
          };
          return (
            <div
              key={it.id}
              className={`junk junk--${it.kind} ${lv ? 'is-leaving' : ''} ${it.drag ? 'is-dragging' : ''}`}
              style={style}
              onPointerDown={(e) => onDown(e, it)}
              onPointerMove={(e) => onMove(e, it)}
              onPointerUp={(e) => onUp(e, it)}
              onPointerCancel={(e) => onUp(e, it)}
            >
              {it.kind === 'slime' ? (
                <svg viewBox="0 0 100 60" className="slime">
                  <path d="M6 34 Q4 14 26 12 Q40 2 58 10 Q82 6 92 26 Q100 44 80 50 Q60 60 38 54 Q12 56 6 34 Z" fill="#6f8f3a" />
                  <path d="M20 28 Q30 18 46 22 Q36 30 20 28 Z M60 20 Q72 18 78 28 Q68 30 60 20 Z" fill="#9ab84f" opacity={0.8} />
                  <circle cx="34" cy="40" r="5" fill="#506a28" /><circle cx="66" cy="38" r="4" fill="#506a28" />
                </svg>
              ) : <img src={it.src} alt={it.kind} draggable={false} />}
              {hint?.id === it.id && <span className="junk__hint" style={{ transform: `translate(-50%, -6px) rotate(${-it.rot}deg)` }}>{hint.text}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Water-Saving Prompts (goal)

const MAX_POURS = 8;
const BAND = 8;
/** Pot sprites drawn at different scales: width relative to the pot rim, and a nudge to centre the pot. */
const POTS = {
  empty: { src: `${ART}/pot-empty.png`, scale: 1.154, dx: 0 },
  plant: { src: `${ART}/pot-plant.png`, scale: 1.221, dx: 0 },
  dead: { src: `${ART}/pot-dead.png`, scale: 1.075, dx: 3.5 },
};

/** Water each soil column into its marked range. Over the top drowns the plant; only 8 pours in total. */
export function WaterSaving({ onFinish }: GameProps) {
  const targets = useMemo(() => Array.from({ length: 5 }, () => Math.round(rand(30, 80))), []);
  const [levels, setLevels] = useState([0, 0, 0, 0, 0]);
  const levelsRef = useRef(levels);
  const [sel, setSel] = useState(0);
  const [pours, setPours] = useState(0);
  const poursRef = useRef(0);
  const pouring = useRef(false);
  const { finish, done } = useOnce(onFinish);
  const ok = (i: number, lv = levels) => Math.abs(lv[i] - targets[i]) <= BAND;
  const dead = (i: number, lv = levels) => lv[i] > targets[i] + BAND;

  /** Every pot settled, or out of pours: all five must be growing to win. */
  const check = () => {
    const lv = levelsRef.current;
    const settled = lv.every((_, i) => ok(i, lv) || dead(i, lv));
    if (!settled && poursRef.current < MAX_POURS) return;
    const won = lv.every((_, i) => ok(i, lv));
    setTimeout(() => finish(won, won ? (poursRef.current <= 6 ? 10 : poursRef.current <= 7 ? 5 : 0) : 0), 900);
  };

  useLoop((dt) => {
    if (!pouring.current || done.current) return;
    const next = [...levelsRef.current];
    next[sel] = Math.min(100, next[sel] + dt * 38);
    levelsRef.current = next;
    setLevels(next);
    // Past the upper limit the plant drowns and the pour stops by itself.
    if (dead(sel, next)) { pouring.current = false; check(); }
  });
  const start = () => {
    if (done.current || pouring.current || poursRef.current >= MAX_POURS || dead(sel)) return;
    pouring.current = true;
    poursRef.current += 1;
    setPours(poursRef.current);
  };
  const stop = () => {
    if (!pouring.current) return;
    pouring.current = false;
    check();
  };
  const left = MAX_POURS - pours;

  return (
    <div className="mg mg--ocean">
      <div className="mg__stats"><span>💧 {left}/{MAX_POURS} pours left</span><span className="small">Pick a plot, then hold to pour. Stop between the two lines — too much drowns the plant.</span><span>🌱 {levels.filter((_, i) => ok(i)).length}/5</span></div>
      <div className="seedlings">
        {levels.map((lv, i) => {
          const pot = dead(i) ? POTS.dead : ok(i) ? POTS.plant : POTS.empty;
          return (
            <button key={i} className={`seedling ${sel === i ? 'is-sel' : ''} ${ok(i) ? 'is-ok' : ''} ${dead(i) ? 'is-dead' : ''}`} onClick={() => setSel(i)} aria-label={`plot ${i + 1}`}>
              <span className="seedling__pot" style={{ backgroundImage: `url(${ART}/soil.jpg)` }}>
                <span className="seedling__water" style={{ height: `${lv}%` }} />
                <span className="seedling__band" style={{ bottom: `${targets[i] - BAND}%`, height: `${BAND * 2}%` }} />
              </span>
              <span className="seedling__plot">
                <img key={pot.src} src={pot.src} alt={dead(i) ? 'drowned plant' : ok(i) ? 'growing plant' : 'empty pot'} draggable={false} style={{ width: `${pot.scale * 100}%`, transform: `translateX(${pot.dx}%)` }} />
              </span>
            </button>
          );
        })}
      </div>
      <div className="row">
        <button className="btn btn--teal btn--lg" disabled={left <= 0 || dead(sel)} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop}>{dead(sel) ? 'This plant drowned' : left <= 0 ? 'No pours left' : 'Hold to pour'}</button>
      </div>
    </div>
  );
}
