import { useState } from 'react';
import { acceptedBy, mePlayer, neighbours, useGame, zoneProgress } from '../game/store';
import type { ActivityDef, Timing, ZoneId } from '../game/types';
import { ACTIVITIES, ZONES } from '../data/content';
import { CLIMATE, TERRAIN, WILDLIFE, regionById, regionsOf } from '../data/world';
import { COOP_MAX, INCIDENT_SPREAD_MS } from '../data/balance';
import { localSeason, regionCost, regionHazard, routeConditions, routeInfo, travelCost } from '../game/world';
import { capName } from '../game/helpers';
import { ZoneScene } from '../components/ZoneScene';
import { StationPanel, TaskList } from '../components/Station';
import { Frame, Hud, Slab } from '../components/ui';

export const TIMING_LABEL: Record<Timing, string> = { timed: '⏱ Timed', goal: '🎯 Goal', relaxed: '🌿 Relaxed' };

const ACT_ICON: Record<string, string> = {
  'fish-or-plastic': '🐟', 'turtle-rescue': '🐢', 'water-gates': '🚰', 'whale-cleaning': '🐋', 'water-saving': '💧', 'fish-food': '🦐',
  'waste-sorting': '♻️', 'landfill-escape': '🗑️', 'garbage-monster': '👾', 'catch-rubbish': '🧺',
  'water-carrier': '🏺', 'beat-heat': '☀️', 'last-water': '🌴', 'repair-pump': '🔧',
  'plant-forest': '🌱', 'build-nest': '🪺', 'hidden-wildlife': '🦘',
  'habitat-match': '🦭', 'ice-path': '🧊', 'save-chicks': '🐧', 'melting-platforms': '❄️', 'egg-balance': '🥚', 'ice-stacking': '🧱',
  'factory-shutdown': '🏭', 'chemical-matching': '🧪', 'find-contaminant': '🔍', 'toxic-countdown': '☣️',
};

function ActivityCard({ a }: { a: ActivityDef }) {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const here = me.region === a.region;
  const req = state.requests.find((r) => r.from === me.id && r.status === 'open' && r.activity === a.id);
  const busy = !!me.downedAt || !!me.restingUntil;
  const region = regionById(a.region);
  return (
    <article className={`card card--${a.timing} ${a.implemented ? '' : 'is-soon'} ${here ? '' : 'is-away'}`}>
      <div className="card__art">
        <span>{ACT_ICON[a.id] ?? '✨'}</span>
        <em className="card__reward"><i className="coin" />{a.reward}</em>
      </div>
      <div className="card__body">
        <b>{a.name}</b>
        <p>{a.blurb}</p>
        <div className="card__tags">
          <span>{TIMING_LABEL[a.timing]}</span>
          <span>{a.coop ? '👥 Co-op' : '👤 Solo'}</span>
          {a.heartOnFail && <span className="is-risk">−♥ on fail</span>}
        </div>
      </div>
      <div className="card__foot">
        {!a.implemented ? (
          <span className="muted">Coming soon</span>
        ) : !here ? (
          <button className="btn btn--ghost btn--sm" disabled={busy} onClick={() => dispatch({ type: 'moveRegion', player: me.id, region: a.region })}>
            Go to {region.name} · ⚡{regionCost(state, me, a.region)}
          </button>
        ) : req ? (
          <>
            <small>{acceptedBy(req).length ? `${acceptedBy(req).map(capName).join(', ')} accepted!` : 'Request sent…'}</small>
            <button className="btn btn--gold btn--sm" disabled={!acceptedBy(req).length} onClick={() => dispatch({ type: 'startCoop', request: req.id })}>
              Start ({acceptedBy(req).length + 1}/{COOP_MAX})
            </button>
            <button className="btn btn--ghost btn--sm" onClick={() => dispatch({ type: 'cancelRequest', request: req.id })}>Cancel</button>
          </>
        ) : (
          <>
            <button className="btn btn--gold btn--sm" disabled={busy} onClick={() => dispatch({ type: 'openActivity', id: a.id })}>Play</button>
            {a.coop && <button className="btn btn--teal btn--sm" disabled={busy} onClick={() => dispatch({ type: 'sendRequest', player: me.id, activity: a.id })}>Ask for help</button>}
          </>
        )}
      </div>
    </article>
  );
}

export function ZoneView() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const [side, setSide] = useState<'objectives' | 'station'>('objectives');
  const [nearZone, setNearZone] = useState<ZoneId | null>(null);
  const zone = ZONES[me.zone];
  const zs = state.zones[me.zone];
  const health = zoneProgress(zs);
  const ls = localSeason(state, me.zone);
  const region = regionById(me.region);
  const inRegion = state.players.filter((p) => p.zone === me.zone && p.region === me.region);
  const inZone = state.players.filter((p) => p.zone === me.zone);
  const downedHere = inZone.filter((p) => p.downedAt && p.id !== me.id);
  const incident = state.incidents.active[me.zone];
  const wildHere = WILDLIFE.filter((w) => state.world.wildlife[w.id]?.region === me.region).map((w) => w.id);
  const hz = regionHazard(state, me.region);
  // Playable here first, then playable elsewhere in the zone, then the ones still to come.
  const rank = (a: ActivityDef) => (!a.implemented ? 2 : a.region === me.region ? 0 : 1);
  const acts = ACTIVITIES.filter((a) => a.zone === me.zone).sort((a, b) => rank(a) - rank(b));
  const near = neighbours(state.routes, me.zone);
  const objectivesZone = nearZone && near.includes(nearZone) ? nearZone : me.zone;

  return (
    <Frame>
      <Hud />
      <main className="zoneview">
        <Slab title="Regions" className="zoneview__left">
          <ul className="regions">
            {regionsOf(me.zone).map((r) => {
              const here = r.id === me.region;
              const cost = here ? 0 : regionCost(state, me, r.id);
              const h = regionHazard(state, r.id);
              const who = state.players.filter((p) => p.zone === me.zone && p.region === r.id);
              return (
                <li key={r.id}>
                  <button
                    className={`region ${here ? 'is-here' : ''} region--${r.danger}`}
                    disabled={here || !!me.downedAt || !!me.restingUntil}
                    onClick={() => dispatch({ type: 'moveRegion', player: me.id, region: r.id })}
                  >
                    <span className="region__icon">{TERRAIN[r.terrain].icon}</span>
                    <span className="region__main">
                      <b>{r.name}</b>
                      <small>{TERRAIN[r.terrain].name} · {r.elevation}</small>
                      {h && <small className="region__hazard">⚠ Seasonal hazard{h.gear ? ' — gear advised' : ''}</small>}
                    </span>
                    <span className="region__side">
                      {here ? <em>Here</em> : <em>⚡{cost}</em>}
                      <span className="region__who">{who.map((p) => <img key={p.id} src={`/ibas/${p.iba}.png`} alt={p.id} />)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <h4 className="subhead">Routes out</h4>
          <ul className="routes-out">
            {near.map((z) => {
              const conds = routeConditions(state, me.zone, z);
              const cost = travelCost(state, me, z);
              return (
                <li key={z}>
                  <button className="route-btn" disabled={!!me.downedAt || !!me.restingUntil || me.energy < cost} onClick={() => dispatch({ type: 'travel', player: me.id, zone: z })}>
                    <span><b>{ZONES[z].name}</b><small>{routeInfo(me.zone, z).name}{conds.length ? ` · ${conds.map((c) => c.label).join(', ')}` : ''}</small></span>
                    <em>⚡{cost}</em>
                  </button>
                </li>
              );
            })}
          </ul>
          <button className="btn btn--teal camp" disabled={!!me.restingUntil || me.energy >= 99 || !!me.downedAt} onClick={() => dispatch({ type: 'rest', player: me.id })}>
            {me.restingUntil ? '🔥 Resting…' : '⛺ Make camp'}
          </button>
        </Slab>

        <section className="zoneview__center">
          <div className="zone-title">
            <div>
              <h2>{zone.name} <span>· {region.name}</span></h2>
              <p>{CLIMATE[me.zone].setting} · {CLIMATE[me.zone].temperature} · <span title={ls.note}>{ls.icon} {ls.name}</span></p>
            </div>
            <div className="ring" style={{ ['--p' as string]: `${health * 360}deg` }}>
              <span>{Math.round(health * 100)}<small>%</small></span>
              {zs.reachedFull && <i title="Reached 100% at least once">★</i>}
            </div>
          </div>

          {incident && (
            <div className="alert alert--incident">
              <b>⚠ {incident.label}</b> — {incident.cause} {state.now - incident.since > INCIDENT_SPREAD_MS ? 'It seems to be spreading.' : ''}
              <small> Earlier restoration is safe; this is new work.</small>
            </div>
          )}
          {downedHere.map((p) => (
            <div key={p.id} className="alert alert--down">
              <span>😢 {capName(p.id)} is downed and crying!</span>
              <button className="btn btn--gold btn--sm" disabled={me.hearts < 1 || !!me.downedAt} onClick={() => dispatch({ type: 'giveHeart', from: me.id, to: p.id })}>Give a ♥</button>
            </div>
          ))}

          <ZoneScene zone={me.zone} region={me.region} health={health} players={inRegion} weather={ls.weather} incident={!!incident} wildlife={wildHere} />

          <div className="hand">
            {acts.map((a) => <ActivityCard key={a.id} a={a} />)}
          </div>

          <div className="field-notes">
            <div>
              <h4>Field notes</h4>
              <ul>{region.observe.map((o) => <li key={o}>{o}</li>)}</ul>
              <p className="field-notes__history">{region.history}</p>
            </div>
            <dl>
              <dt>Water</dt><dd>{region.water}</dd>
              <dt>Wildlife</dt><dd>{region.wildlife}</dd>
              <dt>Resources</dt><dd>{region.resources}</dd>
              <dt>Footing</dt><dd>{TERRAIN[region.terrain].feel}</dd>
              <dt>Danger</dt><dd className={`danger--${region.danger}`}>{hz ? `${hz.why}` : region.hazard}</dd>
            </dl>
          </div>

        </section>

        <Slab className="zoneview__right">
          <div className="tabs">
            <button className={`tab ${side === 'objectives' ? 'is-active' : ''}`} onClick={() => setSide('objectives')}>Objectives</button>
            <button className={`tab ${side === 'station' ? 'is-active' : ''}`} onClick={() => setSide('station')}>Station</button>
          </div>
          {side === 'objectives' ? (
            <>
              <div className="chips">
                {[me.zone, ...near].map((z) => (
                  <button key={z} className={`chip ${objectivesZone === z ? 'is-active' : ''}`} onClick={() => setNearZone(z)}>
                    {z === me.zone ? 'Here' : ZONES[z].name} · {Math.round(zoneProgress(state.zones[z]) * 100)}%
                  </button>
                ))}
              </div>
              <TaskList zone={objectivesZone} />
              <p className="muted small">You can give materials here or to any zone one route away.</p>
            </>
          ) : (
            <StationPanel />
          )}
        </Slab>
      </main>
    </Frame>
  );
}
