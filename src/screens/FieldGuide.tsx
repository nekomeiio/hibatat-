import { useState } from 'react';
import { useGame } from '../game/store';
import type { ZoneId } from '../game/types';
import { ZONES, ZONE_IDS } from '../data/content';
import {
  CLIMATE, FLOWS, FLOW_COLOR, LOCAL_SEASONS, ROUTE_INFO, SEASON_ICON, SEASON_NAMES, TERRAIN, WILDLIFE,
  type Terrain,
} from '../data/world';
import { Space } from '../components/ui';

type Tab = 'zones' | 'seasons' | 'flows' | 'wildlife' | 'travel';
const TABS: [Tab, string][] = [
  ['zones', 'Zones & regions'], ['seasons', 'Seasons'], ['flows', 'Planetary flows'],
  ['wildlife', 'Wildlife'], ['travel', 'Travel'],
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
                never comes back on its own: make camp to rest and refill it. Nothing here is meant to punish — just to make routes worth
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
            </>
          )}
        </div>
      </div>
    </div>
  );
}
