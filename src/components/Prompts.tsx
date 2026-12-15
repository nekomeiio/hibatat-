import { mePlayer, useGame } from '../game/store';
import { ZONES } from '../data/content';
import { GAMBLE_ANSWER_MS } from '../data/balance';
import { capName } from '../game/helpers';
import { Iba } from './Iba';

/** How long the Double or Nothing outcome stays up. */
const RESULT_MS = 3500;

/** Pop-ups that need an answer: Double or Nothing, and SOS calls (these reach you even mid-game). */
export function Prompts() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state);
  if (!me) return null;
  const g = state.gamble;
  const sos = state.sos.find((x) => x.to === me.id && x.status === 'open');

  if (sos) {
    const from = state.players.find((p) => p.id === sos.from)!;
    const mid = state.screen === 'activity';
    return (
      <div className="modal prompt">
        <div className="modal__body prompt__card prompt__card--sos" role="alertdialog" aria-label="SOS">
          <Iba id={from.iba} size={72} mood={from.downedAt ? 'downed' : 'worried'} />
          <h3>🆘 {capName(from.id)} needs you!</h3>
          <p>{capName(from.id)} is {from.downedAt ? 'crying' : 'struggling with their games'} in <b>{ZONES[sos.zone].name}</b> and asked you to come and help.</p>
          <ul className="prompt__facts">
            <li>You can leave {mid ? 'this mini-game' : 'your continent'} now — <b>no heart lost</b>.</li>
            {state.lockedZone && state.lockedZone !== sos.zone && <li>Your {ZONES[state.lockedZone].name} task clock pauses while you help.</li>}
            <li>Every game you win there helps {capName(from.id)} too.</li>
          </ul>
          <div className="prompt__actions">
            <button className="btn btn--gold" onClick={() => dispatch({ type: 'answerSos', id: sos.id, accept: true })} disabled={!!me.downedAt}>Go help</button>
            <button className="btn btn--ghost" onClick={() => dispatch({ type: 'answerSos', id: sos.id, accept: false })}>Not now</button>
          </div>
        </div>
      </div>
    );
  }

  if (g.offerAt !== null && state.screen !== 'activity') {
    const left = Math.max(0, Math.ceil((GAMBLE_ANSWER_MS - (state.now - g.offerAt)) / 1000));
    return (
      <div className="modal prompt">
        <div className="modal__body prompt__card prompt__card--gamble" role="alertdialog" aria-label="Double or Nothing">
          <div className="prompt__dice" aria-hidden>🎲</div>
          <h3>Double or Nothing?</h3>
          <p>Bet <b>all {me.points} points</b> on a coin flip.</p>
          <div className="prompt__odds">
            <span className="is-win">Win<b>{me.points * 2}</b></span>
            <span className="is-lose">Lose<b>0</b></span>
          </div>
          <div className="prompt__actions">
            <button className="btn btn--gold" onClick={() => dispatch({ type: 'gamble', accept: true })}>Accept</button>
            <button className="btn btn--ghost" autoFocus onClick={() => dispatch({ type: 'gamble', accept: false })}>Decline</button>
          </div>
          <small className="muted">Declining keeps your points · closes in {left}s</small>
        </div>
      </div>
    );
  }

  if (g.result && state.now - g.result.at < RESULT_MS && state.screen !== 'activity') {
    const r = g.result;
    return (
      <div className="modal prompt">
        <div className={`modal__body prompt__card prompt__card--result ${r.win ? 'is-win' : 'is-lose'}`} role="status">
          <div className="prompt__dice" aria-hidden>{r.win ? '🎉' : '💸'}</div>
          <h3>{r.win ? 'Doubled!' : 'Nothing this time'}</h3>
          <p>{r.before} → <b>{r.win ? r.before * 2 : 0}</b> points</p>
        </div>
      </div>
    );
  }
  return null;
}
