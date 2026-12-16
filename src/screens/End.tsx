import { useEffect, useRef, useState } from 'react';
import { earthProgress, pct, regionProgress, useGame } from '../game/store';
import { SESSION_TARGET_MS } from '../data/balance';
import { ZONES, ZONE_IDS } from '../data/content';
import { Iba } from '../components/Iba';
import { playSfx } from '../game/sfx';

/** The oops clip is 1.35 s long; it plays through twice. */
const OOPS_MS = 2700;
/** When the Earth bursts in the clip (its 13th frame). */
const EXPLODE_MS = 600;

/**
 * Where the Ibas float around the island, in the art's own pixels (1672 × 941): centre x, feet y.
 * Filled in pairs, one each side, so any team size stays balanced.
 */
const IBA_SPOTS: [number, number][] = [[662, 330], [1004, 330], [580, 268], [1086, 268], [538, 360], [1128, 360]];
const ART_W = 1672, ART_H = 941;

export function EndScreen() {
  const { state, dispatch } = useGame();
  const won = state.homeBuilt;
  // Out of time: a celebration of what the team managed, not a defeat.
  const timeUp = !won && state.endReason === 'time';
  const saved = ZONE_IDS.filter((z) => state.zones[z].reachedFull).length;
  const earth = pct(earthProgress(state));
  // Out of time without saving Earth: the "oops" clip plays first, then the results fade in.
  const [oops, setOops] = useState(timeUp);
  const blasted = useRef(false);
  // Every region saved, Earth 100% restored: a victory fanfare as the celebration appears (once).
  const cheered = useRef(false);
  useEffect(() => {
    if (!won || cheered.current) return;
    cheered.current = true;
    playSfx('victory', 300);
  }, [won]);
  useEffect(() => {
    if (!oops) return;
    // The Earth blows up EXPLODE_MS into the clip: the blast goes off with it (once).
    if (!blasted.current) playSfx('explosion', EXPLODE_MS);
    blasted.current = true;
    const t = setTimeout(() => setOops(false), OOPS_MS);
    return () => clearTimeout(t);
  }, [oops]);
  // The Ibas are sized from the stage's width so they keep their place beside the island at any screen size.
  const stage = useRef<HTMLDivElement>(null);
  const [stageW, setStageW] = useState(ART_W);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setStageW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [oops]);
  if (oops) {
    return (
      <div className="oops" role="img" aria-label="Oops — time ran out before Earth was restored">
        <img src={`/oops.gif?play=${state.startedAt}`} alt="" />
      </div>
    );
  }

  const mins = state.startedAt ? Math.round((state.now - state.startedAt) / 60000) : 0;
  const limit = Math.round(SESSION_TARGET_MS / 60_000);
  const title = won ? 'Earth restored!' : timeUp ? 'Time’s up!' : 'Earth was lost';
  const summary = won
    ? `You did it! Together you saved all 6 regions and restored Earth to 100%. The Ibas have found their Forever Home.`
    : timeUp
    ? `The ${limit} minutes are up! Together you saved ${saved} of 6 regions and restored Earth to ${earth}%. ${
        saved ? 'Every bit of green counts!' : earth > 0 ? 'Good start — next time, finish a whole region.' : 'Next time, try to save a whole region.'
      }`
    : `Every Iba was downed for too long. You saved ${saved} of 6 regions and restored Earth to ${earth}% before it slipped away.`;
  const mood = won ? 'celebrate' : timeUp ? (saved ? 'happy' : 'idle') : 'downed';
  const ibaSize = Math.round(stageW * 0.06);

  return (
    <div className="end-scene">
      <div className="end-stage" ref={stage}>
        <h1 className={`end-stage__title ${title.length > 12 ? 'end-stage__title--long' : ''}`}>{title}</h1>
        <div className="end-stage__glow" aria-hidden />
        <img className="end-stage__island" src="/end/island.webp" alt="" draggable={false} />
        {state.players.slice(0, IBA_SPOTS.length).map((p, i) => {
          const [x, y] = IBA_SPOTS[i];
          return (
            <div key={p.id} className="end-stage__iba" style={{ left: `${(x / ART_W) * 100}%`, top: `${(y / ART_H) * 100}%`, animationDelay: `${i * -0.7}s` }}>
              <Iba id={p.iba} mood={mood} size={ibaSize} flip={x > ART_W / 2} />
            </div>
          );
        })}
        <p className="end-stage__summary" aria-live="polite">{summary}</p>
        <section className="end-board" aria-labelledby="end-board-title">
          <h2 id="end-board-title" className="end-board__title">Restoration results – {mins} min</h2>
          <ul className="end-board__list">
            {ZONE_IDS.map((z) => (
              <li key={z}>
                <span>{ZONES[z].name}</span>
                <b>{pct(regionProgress(state, z))}% restored</b>
              </li>
            ))}
          </ul>
        </section>
        <button className="end-stage__menu" onClick={() => dispatch({ type: 'reset' })}>Main menu</button>
      </div>
    </div>
  );
}
