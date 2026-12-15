import { useMemo } from 'react';
import { shuffle, useGame } from '../game/store';
import { IBAS } from '../data/content';
import { Iba } from '../components/Iba';
import { Space } from '../components/ui';

export function Lobby() {
  const { state, dispatch } = useGame();
  const others = useMemo(() => shuffle(IBAS.filter((i) => i.id !== state.me)), [state.me]);
  if (!state.me) return null;

  return (
    <div className="screen lobby">
      <Space />
      <h2 className="screen-title">Landing party</h2>
      <p className="screen-sub">3–6 Ibas per session. Online play isn't connected yet — the others are simulated players on this device.</p>
      <div className="lobby__count">
        <button className="icon-btn" onClick={() => dispatch({ type: 'lobbySize', size: state.lobbySize - 1 })} disabled={state.lobbySize <= 3} aria-label="Fewer players">−</button>
        <span><b>{state.lobbySize}</b> Ibas</span>
        <button className="icon-btn" onClick={() => dispatch({ type: 'lobbySize', size: state.lobbySize + 1 })} disabled={state.lobbySize >= 6} aria-label="More players">+</button>
      </div>
      <div className="pods">
        {Array.from({ length: 6 }, (_, i) => {
          const open = i >= state.lobbySize;
          const iba = i === 0 ? state.me! : others[i - 1].id;
          return (
            <div key={i} className={`pod ${open ? 'pod--open' : ''} ${i === 0 ? 'pod--you' : ''}`}>
              <div className="pod__glass">{!open && <Iba id={iba} size={160} mood={i === 0 ? 'happy' : 'idle'} />}</div>
              <div className="pod__plate">
                {open ? <span className="muted">Empty pod</span> : (
                  <>
                    <strong>{IBAS.find((x) => x.id === iba)!.name}</strong>
                    <span className={`tag ${i === 0 ? 'tag--you' : 'tag--bot'}`}>{i === 0 ? 'You' : '🤖 Simulated'}</span>
                    <span className="tag tag--ready">Ready</span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="row">
        <button className="btn btn--ghost" onClick={() => dispatch({ type: 'nav', screen: 'select' })}>Change Iba</button>
        <button className="btn btn--gold btn--lg" onClick={() => dispatch({ type: 'start', others: others.map((o) => o.id) })}>Launch to Earth</button>
      </div>
    </div>
  );
}
