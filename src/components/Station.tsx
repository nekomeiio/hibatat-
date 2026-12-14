import { useState } from 'react';
import { allZonesFull, canReach, mePlayer, shortage, useGame } from '../game/store';
import type { ZoneId } from '../game/types';
import { MATERIALS, MATERIAL_IDS, ZONES } from '../data/content';
import { FACILITIES, FACTIONS, GEAR, MATERIAL_WEIGHT, type GearId } from '../data/world';
import { FACTION_PERK_AT, HOME_REQUIREMENT, MATERIAL_PRICE, STOCK_TARGET } from '../data/balance';
import { capacity, carried, caravanPrice, facilityOnline, price, zoneShipping } from '../game/world';
import { ProgressBar } from './ui';

type Tab = 'shop' | 'gear' | 'caravan' | 'factions';

/** Restoration Station: the shop, gear, the visiting caravan and faction standing. */
export function StationPanel() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const [tab, setTab] = useState<Tab>('shop');
  const scarce = shortage(state);
  const ev = state.events.active;
  const claimed = ev?.kind === 'resourceShift' && ev.claimed.includes(me.id);
  const c = state.world.caravan;
  const caravanHere = !c.to && c.zone === me.zone;
  const room = capacity(me) - carried(me);
  const tabs: [Tab, string][] = [['shop', 'Materials'], ['gear', 'Gear'], ['caravan', caravanHere ? 'Caravan 🦦' : 'Caravan'], ['factions', 'Factions']];

  return (
    <div className="station">
      <div className="tabs">
        {tabs.map(([id, label]) => (
          <button key={id} className={`tab ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === 'shop' && (
        <>
          {scarce && (
            <p className="note note--ember">
              🏜️ <b>Resource Shift:</b> {MATERIALS[scarce].name} can't be bought. Trade, find the caravan, or{' '}
              {claimed ? 'you already claimed your emergency supply.' : 'finish any activity for one emergency supply.'}
            </p>
          )}
          <ul className="rows">
            {MATERIAL_IDS.map((m) => {
              const p = price(state, m);
              const stock = Math.floor(state.world.stock[m]);
              const blocked = scarce === m || stock < 1;
              const heavy = MATERIAL_WEIGHT[m] > room;
              return (
                <li key={m} className={`row-card ${blocked ? 'is-blocked' : ''}`}>
                  <span className="row-card__icon">{MATERIALS[m].icon}</span>
                  <span className="row-card__main">
                    <b>{MATERIALS[m].name}</b>
                    <small>
                      Stock {stock}/{STOCK_TARGET} · wt {MATERIAL_WEIGHT[m]}
                      {p > MATERIAL_PRICE[m] ? ' · scarce' : p < MATERIAL_PRICE[m] ? ' · faction deal' : ''}
                    </small>
                    <ProgressBar value={state.world.stock[m] / STOCK_TARGET} tone={stock < 2 ? 'ember' : 'leaf'} />
                  </span>
                  <button
                    className="btn btn--teal btn--sm"
                    disabled={blocked || heavy || me.points < p || !!me.downedAt}
                    title={heavy ? 'Too heavy for your pack' : blocked ? 'Unavailable' : ''}
                    onClick={() => dispatch({ type: 'buy', player: me.id, material: m })}
                  >
                    {scarce === m ? 'Shortage' : stock < 1 ? 'Sold out' : <><i className="coin" /> {p}</>}
                  </button>
                </li>
              );
            })}
          </ul>
          <Supply />
        </>
      )}

      {tab === 'gear' && (
        <ul className="rows">
          {(Object.keys(GEAR) as GearId[]).map((g) => {
            const def = GEAR[g];
            const owned = me.gear.includes(g);
            return (
              <li key={g} className={`row-card ${owned ? 'is-owned' : ''}`}>
                <span className="row-card__icon">{def.icon}</span>
                <span className="row-card__main"><b>{def.name}</b><small>{def.solves}</small></span>
                <button className="btn btn--teal btn--sm" disabled={owned || me.points < def.price} onClick={() => dispatch({ type: 'buyGear', player: me.id, gear: g })}>
                  {owned ? 'Owned' : <><i className="coin" /> {def.price}</>}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {tab === 'caravan' && (
        caravanHere ? (
          <>
            <p className="note">🦦 The Driftwood Traders are docked here. They sell from their own hold — even during a shortage.</p>
            <ul className="rows">
              {MATERIAL_IDS.filter((m) => c.goods[m]).map((m) => (
                <li key={m} className="row-card">
                  <span className="row-card__icon">{MATERIALS[m].icon}</span>
                  <span className="row-card__main"><b>{MATERIALS[m].name}</b><small>{c.goods[m]} in the hold</small></span>
                  <button
                    className="btn btn--teal btn--sm"
                    disabled={me.points < caravanPrice(state, m) || MATERIAL_WEIGHT[m] > room}
                    onClick={() => dispatch({ type: 'buyCaravan', player: me.id, material: m })}
                  >
                    <i className="coin" /> {caravanPrice(state, m)}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="note">
            🦦 The Driftwood raft is {c.to ? `sailing ${ZONES[c.zone].name} → ${ZONES[c.to].name}` : `docked in ${ZONES[c.zone].name}`}
            {c.stalled ? ` (${c.stalled.toLowerCase()})` : ''}. Storms keep them in port.
          </p>
        )
      )}

      {tab === 'factions' && (
        <ul className="rows">
          {FACTIONS.map((f) => {
            const st = state.world.standing[f.id];
            return (
              <li key={f.id} className="row-card row-card--tall">
                <span className="row-card__icon">{f.icon}</span>
                <span className="row-card__main">
                  <b>{f.name}</b>
                  <small>{f.goal}</small>
                  <ProgressBar value={st / 100} tone={st >= FACTION_PERK_AT ? 'leaf' : 'gold'} />
                  <small>
                    {st >= FACTION_PERK_AT
                      ? `Friends: ${f.discount.length ? `${f.discount.map((m) => MATERIALS[m].icon).join(' ')} 25% cheaper` : 'caravan sells at base price'}`
                      : `Standing ${Math.round(st)}/${FACTION_PERK_AT} — they like ${f.likes.length ? f.likes.map((m) => MATERIALS[m].icon).join(' ') : 'fair trade at the caravan'}`}
                  </small>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Where the planet's supply comes from right now. */
function Supply() {
  const { state } = useGame();
  return (
    <div className="supply">
      <h4>Supply chain</h4>
      <ul>
        {Object.entries(FACILITIES).map(([taskId, f]) => {
          const on = facilityOnline(state, taskId);
          const ships = zoneShipping(state, f.zone);
          return (
            <li key={taskId} className={on ? (ships ? 'is-on' : 'is-stuck') : ''}>
              {MATERIALS[f.material].icon} {f.name} <small>({ZONES[f.zone].name})</small>
              <em>{on ? (ships ? 'shipping' : 'storm-bound') : 'offline'}</em>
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
  return (
    <ul className="tasks">
      {state.zones[zone].tasks.map((t) => {
        const done = t.contributed >= t.required;
        const fac = FACILITIES[t.id];
        return (
          <li key={t.id} className={`task ${done ? 'is-done' : ''} ${t.origin === 'incident' ? 'is-incident' : ''}`}>
            <span className="task__icon">{MATERIALS[t.material].icon}</span>
            <span className="task__main">
              <b>{t.label}</b>
              {fac && <small>{done ? `✓ ${fac.name} online` : `Unlocks: ${fac.name}`}</small>}
              <ProgressBar value={t.contributed / t.required} tone={t.origin === 'incident' ? 'ember' : 'leaf'} />
            </span>
            <span className="task__count">{Math.min(t.contributed, t.required)}/{t.required}</span>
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

export function HomePanel() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  if (!allZonesFull(state)) return null;
  return (
    <div className="home-panel">
      <h4>🏡 Build the Forever Home</h4>
      <ul className="rows">
        {MATERIAL_IDS.map((m) => (
          <li key={m} className="row-card">
            <span className="row-card__icon">{MATERIALS[m].icon}</span>
            <span className="row-card__main"><b>{MATERIALS[m].name}</b><small>{state.home[m]}/{HOME_REQUIREMENT[m]}</small></span>
            <button className="btn btn--gold btn--sm" disabled={me.inventory[m] < 1 || state.home[m] >= HOME_REQUIREMENT[m]} onClick={() => dispatch({ type: 'contributeHome', player: me.id, material: m })}>
              Add
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
