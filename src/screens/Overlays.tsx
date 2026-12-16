import { useEffect, useState } from 'react';
import { mePlayer, reviveWindowLeft, useGame } from '../game/store';
import type { GameState } from '../game/types';
import { ALL_DOWNED_MS } from '../data/balance';
import { Iba } from '../components/Iba';
import { Panel } from '../components/ui';

export const allDownedSince = (s: GameState) =>
  s.players.length && s.players.every((p) => p.downedAt) ? Math.max(...s.players.map((p) => p.downedAt!)) : null;

const SPARKS = 8;
/** The spark drifts to a new spot this often — but never while your pointer is on it. */
const DRIFT_MS = 2200;
const randomSpot = () => ({ x: 14 + Math.random() * 72, y: 18 + Math.random() * 64 });

/**
 * Recovery challenge: catch drifting sparks of light. Untimed so it can't make things worse.
 * A dark sky makes the glowing spark easy to spot, it holds still under your pointer, and a row of
 * lights shows how many you've caught.
 */
function Recovery({ onDone }: { onDone: () => void }) {
  const [caught, setCaught] = useState(0);
  const [spot, setSpot] = useState(randomSpot);
  const [held, setHeld] = useState(false);
  const [pops, setPops] = useState<{ id: number; x: number; y: number }[]>([]);
  useEffect(() => {
    if (held) return;
    const id = setInterval(() => setSpot(randomSpot()), DRIFT_MS);
    return () => clearInterval(id);
  }, [held]);
  const catchIt = () => {
    const n = caught + 1;
    setPops((p) => [...p.slice(-3), { id: Date.now(), x: spot.x, y: spot.y }]);
    setCaught(n);
    setHeld(false);
    if (n >= SPARKS) { setTimeout(onDone, 450); return; }
    setSpot(randomSpot());
  };
  return (
    <div className="recovery">
      <p className="recovery__goal">
        {caught >= SPARKS ? 'All the light is back! ✨' : <>Tap the glowing spark — <b>{SPARKS - caught} to go</b></>}
      </p>
      <div className="recovery__lights" role="progressbar" aria-valuemin={0} aria-valuemax={SPARKS} aria-valuenow={caught} aria-label={`${caught} of ${SPARKS} sparks caught`}>
        {Array.from({ length: SPARKS }, (_, i) => <i key={i} className={i < caught ? 'is-lit' : ''} />)}
      </div>
      <div className="recovery__field">
        {pops.map((p) => <span key={p.id} className="recovery__pop" style={{ left: `${p.x}%`, top: `${p.y}%` }}>+1</span>)}
        {caught < SPARKS && (
          <button
            className="spark"
            style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
            onPointerEnter={() => setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onClick={catchIt}
            aria-label={`Spark of light — catch it (${SPARKS - caught} to go)`}
          >
            <span aria-hidden>✨</span>
          </button>
        )}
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
