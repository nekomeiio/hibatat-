import { useEffect, useState } from 'react';
import { mePlayer, reviveWindowLeft, useGame } from '../game/store';
import type { GameState } from '../game/types';
import { ALL_DOWNED_MS } from '../data/balance';
import { Iba } from '../components/Iba';
import { Panel } from '../components/ui';

export const allDownedSince = (s: GameState) =>
  s.players.length && s.players.every((p) => p.downedAt) ? Math.max(...s.players.map((p) => p.downedAt!)) : null;

const SPARKS = 8;

/** Recovery challenge: catch drifting sparks of light. Untimed so it can't make things worse. */
function Recovery({ onDone }: { onDone: () => void }) {
  const [left, setLeft] = useState(SPARKS);
  const [spot, setSpot] = useState({ x: 50, y: 50 });
  useEffect(() => {
    const id = setInterval(() => setSpot({ x: 10 + Math.random() * 80, y: 10 + Math.random() * 80 }), 1100);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="recovery">
      <p>Catch {left} more sparks of light ✨</p>
      <div className="recovery__field">
        <button
          className="spark"
          style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
          onClick={() => {
            setSpot({ x: 10 + Math.random() * 80, y: 10 + Math.random() * 80 });
            if (left <= 1) onDone();
            else setLeft(left - 1);
          }}
          aria-label="spark"
        >
          ✨
        </button>
      </div>
    </div>
  );
}

export function DownedOverlay() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state);
  const [recovering, setRecovering] = useState(false);
  if (!me?.downedAt) return null;
  const windowLeft = reviveWindowLeft(state, me);
  const since = allDownedSince(state);
  return (
    <div className="modal modal--downed">
      <Panel className="modal__body center prose">
        <Iba id={me.iba} mood="downed" size={120} />
        <h2>You're downed!</h2>
        {since ? (
          <p className="warn">
            Every Iba is down! Recover within {Math.ceil(Math.max(0, ALL_DOWNED_MS - (state.now - since)) / 1000)}s or Earth is lost.
          </p>
        ) : windowLeft > 0 ? (
          <p>Your friends have {Math.ceil(windowLeft / 1000)}s to give you a heart…</p>
        ) : (
          <p>Nobody could reach you in time. Try the recovery challenge, or wait — a friend may still help.</p>
        )}
        {recovering ? (
          <Recovery onDone={() => { setRecovering(false); dispatch({ type: 'recover', player: me.id }); }} />
        ) : (
          <button className="btn btn--gold" disabled={windowLeft > 0 && !since} onClick={() => setRecovering(true)}>
            Recovery challenge
          </button>
        )}
      </Panel>
    </div>
  );
}
