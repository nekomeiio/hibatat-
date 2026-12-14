import { useGame } from '../game/store';
import { ZONES, ZONE_IDS } from '../data/content';
import { Iba } from '../components/Iba';
import { HomeWorld } from '../components/Planet';
import { Panel, Space } from '../components/ui';

export function EndScreen() {
  const { state, dispatch } = useGame();
  const won = state.homeBuilt;
  const mins = state.startedAt ? Math.round((state.now - state.startedAt) / 60000) : 0;
  return (
    <div className={`screen end ${won ? 'end--won' : 'end--lost'}`}>
      <Space variant={won ? 'dawn' : 'night'} />
      <h1 className="logo logo--small"><span>{won ? 'Welcome' : 'Earth was'}</span><span>{won ? 'Home' : 'Lost'}</span></h1>
      <div className="end__world">{won ? <HomeWorld /> : <div className="end__dead" />}</div>
      <div className="end__ibas">
        {state.players.map((p) => <Iba key={p.id} id={p.iba} mood={won ? 'celebrate' : 'downed'} size={90} />)}
      </div>
      <p className="screen-sub">
        {won
          ? 'The Ibas have made Earth their Forever Home. It will never be perfect — but now it has caretakers.'
          : 'Every Iba was downed for too long. The little planet could not hold on.'}
      </p>
      <Panel className="sheet">
        <h3>Restoration results · {mins} min</h3>
        <ul className="results">
          {ZONE_IDS.map((z) => (
            <li key={z}><span>{ZONES[z].name}</span><b>{state.zones[z].reachedFull ? '★ Bloomed' : 'Not yet restored'}</b></li>
          ))}
        </ul>
        <p className="muted small">Secret missions and ending variations arrive in Phase 5.</p>
        <div className="row"><button className="btn btn--gold" onClick={() => dispatch({ type: 'reset' })}>Main menu</button></div>
      </Panel>
    </div>
  );
}
