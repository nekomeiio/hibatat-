import { useState } from 'react';
import { useGame } from '../game/store';
import type { ZoneId } from '../game/types';
import { MATERIALS, ZONES, ZONE_IDS } from '../data/content';
import {
  CLIMATE, FACILITIES, FACTIONS, FLOWS, FLOW_COLOR, GEAR, LOCAL_SEASONS, ROUTE_INFO, SEASON_ICON, SEASON_NAMES, TERRAIN, WILDLIFE,
  regionsOf, type GearId, type Terrain,
} from '../data/world';
import { Space } from '../components/ui';

type Tab = 'zones' | 'seasons' | 'flows' | 'economy' | 'factions' | 'wildlife' | 'travel';
const TABS: [Tab, string][] = [
  ['zones', 'Zones & regions'], ['seasons', 'Seasons'], ['flows', 'Planetary flows'], ['economy', 'Supply chains'],
  ['factions', 'Factions'], ['wildlife', 'Wildlife'], ['travel', 'Travel & gear'],
];

/** The world bible, readable in-game. Everything here is the same data the simulation runs on. */
export function FieldGuide() {
  const { state, dispatch } = useGame();
  const [tab, setTab] = useState<Tab>('zones');
  const [zone, setZone] = useState<ZoneId>('americas');
  return (
    <div className="screen guide">
      <Space />
      <div className="guide__book">
        <header className="guide__head">
          <h2>Field Guide to Earth</h2>
          <button className="btn btn--ghost btn--sm" onClick={() => dispatch({ type: 'nav', screen: state.startedAt ? 'map' : 'menu' })}>Close</button>
        </header>
        <nav className="guide__tabs">
          {TABS.map(([id, label]) => <button key={id} className={`tab ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>{label}</button>)}
        </nav>
        <div className="guide__page">
          {tab === 'zones' && (
            <>
              <div className="chips">
                {ZONE_IDS.map((z) => <button key={z} className={`chip ${zone === z ? 'is-active' : ''}`} onClick={() => setZone(z)}>{ZONES[z].name}</button>)}
              </div>
              <h3>{ZONES[zone].name}: {CLIMATE[zone].setting}</h3>
              <dl className="facts">
                <dt>Crisis</dt><dd>{ZONES[zone].crisis}</dd>
                <dt>Latitude</dt><dd>{CLIMATE[zone].latitude}</dd>
                <dt>Temperature</dt><dd>{CLIMATE[zone].temperature}</dd>
                <dt>Rainfall</dt><dd>{CLIMATE[zone].rainfall}</dd>
                <dt>Soil</dt><dd>{CLIMATE[zone].soil}</dd>
                <dt>Vegetation</dt><dd>{CLIMATE[zone].vegetation}</dd>
              </dl>
              <div className="guide__regions">
                {regionsOf(zone).map((r) => (
                  <article key={r.id} className="guide-card">
                    <h4>{TERRAIN[r.terrain].icon} {r.name}</h4>
                    <p className="muted small">{TERRAIN[r.terrain].name} · {r.elevation} · <span className={`danger--${r.danger}`}>{r.danger}</span></p>
                    <ul>{r.observe.map((o) => <li key={o}>{o}</li>)}</ul>
                    <p><i>{r.history}</i></p>
                    <p className="small"><b>Water:</b> {r.water} <b>Wildlife:</b> {r.wildlife} <b>Resources:</b> {r.resources} <b>Hazard:</b> {r.hazard}</p>
                  </article>
                ))}
              </div>
            </>
          )}

          {tab === 'seasons' && (
            <>
              <p>A year passes every 14 minutes — about two and a half years per session. The north and south run opposite seasons, and every zone feels them differently.</p>
              <table className="season-table">
                <thead><tr><th />{SEASON_NAMES.map((n, i) => <th key={n}>{SEASON_ICON[i]} {n}<small> (north)</small></th>)}</tr></thead>
                <tbody>
                  {ZONE_IDS.map((z) => (
                    <tr key={z}>
                      <th>{ZONES[z].name}</th>
                      {LOCAL_SEASONS[z].map((ls, i) => (
                        <td key={i} className={state.startedAt && state.world.season === i ? 'is-now' : ''}>
                          <b>{ls.icon} {ls.name}</b>
                          <small>{ls.note}</small>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {tab === 'flows' && (
            <>
              <p>
                Earth is one system. Every damaged zone builds <b>environmental pressure</b>; some of it travels downstream, on currents or in
                the air. When a zone's pressure reaches 100, something breaks — that is where incidents come from. Restoring a zone
                cuts both what it suffers and what it sends.
              </p>
              <ul className="flow-list">
                {FLOWS.map((f, i) => (
                  <li key={i}>
                    <i style={{ background: FLOW_COLOR[f.what] }} />
                    <b>{ZONES[f.from].name} → {ZONES[f.to].name}</b> <span className="muted">({f.what}, via {f.via})</span>
                    <small>{f.cause}</small>
                  </li>
                ))}
              </ul>
            </>
          )}

          {tab === 'economy' && (
            <>
              <p>
                Station stock is shared by the whole planet. Scavenging adds a trickle of everything; restored facilities add much more —
                but only while their zone has a route the Driftwood rafts can sail. Scarce materials cost more. Storms, closed routes and
                Resource Shifts all ripple through prices.
              </p>
              <ul className="flow-list">
                {Object.entries(FACILITIES).map(([task, f]) => (
                  <li key={task}>
                    <span className="big-icon">{MATERIALS[f.material].icon}</span>
                    <b>{f.name}</b> <span className="muted">({ZONES[f.zone].name})</span>
                    <small>Comes online when “{ZONES[f.zone].baseTasks.find((t) => t.id === task)?.label}” is complete. Run with {FACTIONS.find((x) => x.id === f.faction)!.name}.</small>
                  </li>
                ))}
              </ul>
            </>
          )}

          {tab === 'factions' && (
            <div className="guide__regions">
              {FACTIONS.map((f) => (
                <article key={f.id} className="guide-card">
                  <h4>{f.icon} {f.name}</h4>
                  <p><i>{f.who}</i></p>
                  <dl className="facts">
                    <dt>Goal</dt><dd>{f.goal}</dd>
                    <dt>Territory</dt><dd>{f.territory.length ? f.territory.map((z) => ZONES[z].name).join(', ') : 'The routes between'}</dd>
                    <dt>Resources</dt><dd>{f.resources}</dd>
                    <dt>Attitude</dt><dd>{f.attitude}</dd>
                    <dt>Depends on</dt><dd>{f.depends}</dd>
                    <dt>Relations</dt><dd>{f.relations}</dd>
                  </dl>
                </article>
              ))}
            </div>
          )}

          {tab === 'wildlife' && (
            <ul className="flow-list">
              {WILDLIFE.map((w) => (
                <li key={w.id}>
                  <span className="big-icon">{w.icon}</span>
                  <b>{w.name}</b>
                  <span className="muted"> — now in {state.startedAt ? ZONES[state.world.wildlife[w.id].zone].name : ZONES[w.routine[0][0]].name}</span>
                  <small>{w.why}{w.needs > 0 ? ` They won't come to a zone below ${Math.round(w.needs * 100)}% restoration.` : ''}</small>
                </li>
              ))}
            </ul>
          )}

          {tab === 'travel' && (
            <>
              <p>
                Ibas are small. Every step costs ⚡ energy, depending on the ground, the season and how heavy your pack is. Energy
                returns slowly on its own, or quickly if you make camp. Nothing here is meant to punish — just to make routes worth
                choosing.
              </p>
              <table className="season-table">
                <thead><tr><th>Ground</th><th>Effort</th><th>How it feels</th></tr></thead>
                <tbody>
                  {(Object.keys(TERRAIN) as Terrain[]).map((t) => (
                    <tr key={t}><th>{TERRAIN[t].icon} {TERRAIN[t].name}</th><td>⚡{TERRAIN[t].cost}</td><td>{TERRAIN[t].feel}</td></tr>
                  ))}
                </tbody>
              </table>
              <h4>Routes</h4>
              <ul className="flow-list">
                {Object.entries(ROUTE_INFO).map(([k, r]) => (
                  <li key={k}><b>{r.name}</b> <span className="muted">({k.split('|').map((z) => ZONES[z as ZoneId].name).join(' – ')}, {r.kind})</span></li>
                ))}
              </ul>
              <h4>Gear</h4>
              <ul className="flow-list">
                {(Object.keys(GEAR) as GearId[]).map((g) => (
                  <li key={g}><span className="big-icon">{GEAR[g].icon}</span><b>{GEAR[g].name}</b> <small>{GEAR[g].solves}</small></li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
