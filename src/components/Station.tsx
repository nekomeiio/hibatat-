import { activeTask, canReach, mePlayer, shortage, useGame } from '../game/store';
import type { ZoneId } from '../game/types';
import { MATERIALS } from '../data/content';
import { MATERIAL_WEIGHT } from '../data/world';
import { MATERIAL_PRICE, STOCK_TARGET } from '../data/balance';
import { capacity, carried, price } from '../game/world';
import { ProgressBar, TickBadge } from './ui';

/** m:ss for countdowns. */
export const clock = (ms: number) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

/** The shop: today's three materials, with your coins right there as you buy. */
export function StationPanel() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const scarce = shortage(state);
  const ev = state.events.active;
  const claimed = ev?.kind === 'resourceShift' && ev.claimed.includes(me.id);
  const room = capacity(me) - carried(me);

  return (
    <div className="station">
      <div className="shop-wallet" aria-live="polite">
        <span className="shop-wallet__label">Your coins</span>
        <span className="shop-wallet__coins"><i className="coin" /> {me.points}</span>
        <span className="shop-wallet__pack">🎒 {carried(me)}/{capacity(me)} pack space</span>
      </div>
      {scarce && (
        <p className="note note--ember">
          🏜️ <b>Resource Shift:</b> {MATERIALS[scarce].name} can't be bought. Barter for it, or{' '}
          {claimed ? 'you already claimed your emergency supply.' : 'finish any activity for one emergency supply.'}
        </p>
      )}
      <p className="shop-note">
        <b>New stock in {clock(state.shop.nextAt - state.now)}</b>
        <small>Not what you need? Use <b>🔁 Ask to barter</b> in the 💬 Team chat to swap with another Iba.</small>
      </p>
      <ul className="rows">
        {state.shop.offer.map((m) => {
          const p = price(state, m);
          const stock = Math.floor(state.world.stock[m]);
          // What the shelf shows: nothing during a shortage, and never more than a full shelf.
          const shown = scarce === m ? 0 : Math.min(STOCK_TARGET, stock);
          const blocked = scarce === m || stock < 1;
          const heavy = MATERIAL_WEIGHT[m] > room;
          const short = me.points < p;
          return (
            <li key={m} className={`row-card ${blocked ? 'is-blocked' : ''}`}>
              <span className="row-card__icon">{MATERIALS[m].icon}</span>
              <span className="row-card__main">
                <b>{MATERIALS[m].name}</b>
                <small>
                  You have {me.inventory[m]} · stock {shown}/{STOCK_TARGET}{p > MATERIAL_PRICE[m] ? ' · scarce' : ''}
                  {!blocked && short ? ` · need ${p - me.points} more coins` : ''}
                </small>
                <ProgressBar value={shown / STOCK_TARGET} tone={shown < 2 ? 'ember' : 'leaf'} />
              </span>
              <button
                className="btn btn--teal btn--sm"
                disabled={blocked || heavy || short || !!me.downedAt}
                title={heavy ? 'Too heavy for your pack' : blocked ? 'Unavailable' : short ? 'Not enough coins' : ''}
                aria-label={`Buy ${MATERIALS[m].name} for ${p} coins`}
                onClick={() => dispatch({ type: 'buy', player: me.id, material: m })}
              >
                {scarce === m ? 'Shortage' : stock < 1 ? 'Sold out' : <><i className="coin" /> {p}</>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function TaskList({ zone }: { zone: ZoneId }) {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const reach = canReach(state, me.zone, zone);
  const live = activeTask(state, zone);
  return (
    <ul className="tasks">
      {state.zones[zone].tasks.map((t) => {
        const done = t.contributed >= t.required;
        const left = t.deadline ? t.deadline - state.now : null;
        return (
          <li key={t.id} className={`task ${done ? 'is-done' : ''} ${t.origin === 'incident' ? 'is-incident' : ''} ${live?.id === t.id && left !== null ? 'is-live' : ''}`}>
            <span className="task__icon">{MATERIALS[t.material].icon}</span>
            <span className="task__main">
              <b>{t.label}</b>
              <small>
                Give {t.required} × {MATERIALS[t.material].name}
                {t.origin === 'base' && !done && (left !== null
                  ? <> · <em className={`task__clock ${left < 30_000 ? 'is-warn' : ''}`}>⏱ {clock(left)} left</em></>
                  : <> · ⏱ {clock((t.limitS ?? 0) * 1000)} once it starts</>)}
              </small>
              <ProgressBar value={t.contributed / t.required} tone={t.origin === 'incident' ? 'ember' : 'leaf'} />
            </span>
            {done ? <TickBadge small label="Done" /> : <span className="task__count">{Math.min(t.contributed, t.required)}/{t.required}</span>}
            {!done && (
              <button
                className="btn btn--gold btn--sm"
                disabled={!reach || me.inventory[t.material] < 1 || !!me.downedAt}
                title={me.inventory[t.material] < 1 ? `You need ${MATERIALS[t.material].name}` : 'Give one'}
                onClick={() => dispatch({ type: 'contribute', player: me.id, zone, task: t.id })}
              >
                Give
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
