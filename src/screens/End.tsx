import { useEffect, useState } from 'react';
import { earthProgress, pct, regionProgress, useGame } from '../game/store';
import { SESSION_TARGET_MS } from '../data/balance';
import { ZONES, ZONE_IDS } from '../data/content';
import { Iba } from '../components/Iba';
import { HomeWorld } from '../components/Planet';
import { Panel, Space } from '../components/ui';

/** The oops clip is 1.35 s long; it plays through twice. */
const OOPS_MS = 2700;

export function EndScreen() {
  const { state, dispatch } = useGame();
  const won = state.homeBuilt;
  // Out of time: a celebration of what the team managed, not a defeat.
  const timeUp = !won && state.endReason === 'time';
  const saved = ZONE_IDS.filter((z) => state.zones[z].reachedFull).length;
  const bright = won || timeUp;
  // Out of time without saving Earth: the "oops" clip plays first, then the results fade in.
  const [oops, setOops] = useState(timeUp);
  useEffect(() => {
    if (!oops) return;
    const t = setTimeout(() => setOops(false), OOPS_MS);
    return () => clearTimeout(t);
  }, [oops]);
  if (oops) {
    return (
      <div className="oops" role="img" aria-label="Oops — time ran out before Earth was restored">
        <img src={`/oops.gif?play=${state.startedAt}`} alt="" />
      </div>
    );
  }
  const mins = state.startedAt ? Math.round((state.now - state.startedAt) / 60000) : 0;
  return (
    <div className={`screen end ${bright ? 'end--won' : 'end--lost'}`}>
      <Space variant={bright ? 'dawn' : 'night'} />
      <h1 className="logo logo--small">
        <span>{won ? 'Earth is' : timeUp ? "Time's" : 'Earth was'}</span><span>{won ? 'Restored!' : timeUp ? 'Up!' : 'Lost'}</span>
      </h1>
      <div className="end__world">{bright ? <HomeWorld /> : <div className="end__dead" />}</div>
      <div className="end__ibas">
        {state.players.map((p) => <Iba key={p.id} id={p.iba} mood={won ? 'celebrate' : timeUp ? (saved ? 'happy' : 'idle') : 'downed'} size={90} />)}
      </div>
      <p className="screen-sub">
        {timeUp
          ? `The ${Math.round(SESSION_TARGET_MS / 60_000)} minutes are up! Together you saved ${saved} of 6 regions and restored Earth to ${pct(earthProgress(state))}%. ${saved ? 'Every bit of green counts.' : 'Next time, try to save a whole region.'}`
          : won
          ? 'Congratulations! Every region is saved and Earth is 100% restored. The Ibas have made it their Forever Home — it will never be perfect, but now it has caretakers.'
          : 'Every Iba was downed for too long. The little planet could not hold on.'}
      </p>
      <Panel className="sheet">
        <h3>Restoration results · {mins} min</h3>
        <ul className="results">
          {ZONE_IDS.map((z) => (
            <li key={z}><span>{ZONES[z].name}</span><b>{state.zones[z].reachedFull ? '★ Saved' : `${pct(regionProgress(state, z))}% restored`}</b></li>
          ))}
        </ul>
        <div className="row"><button className="btn btn--gold" onClick={() => dispatch({ type: 'reset' })}>Main menu</button></div>
      </Panel>
    </div>
  );
}
