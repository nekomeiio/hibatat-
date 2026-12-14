import { useRef, useState } from 'react';
import { mePlayer, neighbours, useGame, zoneProgress } from '../game/store';
import type { ZoneId } from '../game/types';
import { ZONES, ZONE_IDS } from '../data/content';
import { CLIMATE, FLOWS, FLOW_COLOR } from '../data/world';
import { localSeason, routeConditions, routeInfo, travelCost } from '../game/world';
import { WorldBoard } from '../components/WorldBoard';
import { Globe } from '../components/Globe';
import { ZONE_ICON, ZoneDiorama } from '../components/ZoneDiorama';
import { HomePanel, StationPanel } from '../components/Station';
import { EarthHealth, Frame, Hud, LogFeed, ProgressBar, Slab } from '../components/ui';

const TIER = (p: number) => (p >= 1 ? 't-full' : p >= 0.66 ? 't-high' : p >= 0.33 ? 't-mid' : 't-low');

export function WorldMap() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const near = neighbours(state.routes, me.zone);
  const [drawer, setDrawer] = useState<'zones' | 'station' | null>(null);
  // Arriving straight from "Launch to Earth": fade in from black and pull the camera in on the globe.
  const arriving = useRef(!!state.startedAt && state.now - state.startedAt < 2500).current;
  // The planet view opens on the spinning globe; diving into a zone reveals the full map.
  // Clicking a zone on the globe shows that zone alone, as a floating-island diorama.
  const [view, setView] = useState<{ mode: 'globe' | 'zone' | 'board'; focus: ZoneId | null }>({ mode: 'globe', focus: null });
  const order = ZONE_IDS;
  const cycle = (d: number) => view.focus && setView({ mode: 'zone', focus: order[(order.indexOf(view.focus) + d + order.length) % order.length] });
  const onDioramaRegion = (region: string) => {
    if (!view.focus) return;
    if (view.focus === me.zone) goRegion(region);
    else if (near.includes(view.focus)) dispatch({ type: 'travel', player: me.id, zone: view.focus });
  };
  const goRegion = (region: string) => {
    if (region !== me.region) dispatch({ type: 'moveRegion', player: me.id, region });
    dispatch({ type: 'nav', screen: 'zone' });
  };
  const go = (z: ZoneId) => (z === me.zone ? dispatch({ type: 'nav', screen: 'zone' }) : near.includes(z) && dispatch({ type: 'travel', player: me.id, zone: z }));
  const flowsLive = FLOWS.map((f, i) => ({ f, amt: state.world.flowNow[i] ?? 0 })).filter((x) => x.amt > 0.05);

  return (
    <Frame>
      <Hud />
      <main className={`hub ${drawer ? `is-${drawer}-open` : ''}`}>
        {arriving && <div className="launch-fade" aria-hidden />}
        <div className="board-wrap">
          {view.mode === 'globe' ? (
            <Globe state={state} meZone={me.zone} arriving={arriving} onEnter={(focus) => setView({ mode: focus ? 'zone' : 'board', focus })} />
          ) : view.mode === 'zone' && view.focus ? (
            <div className="zone-stage paint">
              <ZoneDiorama state={state} zone={view.focus} meId={me.id} onRegion={onDioramaRegion} />
              {(() => {
                const z = view.focus!;
                const p = zoneProgress(state.zones[z]);
                const inc = state.incidents.active[z];
                const here = z === me.zone;
                const canGo = near.includes(z);
                const ls = localSeason(state, z);
                const open = state.zones[z].tasks.filter((t) => t.contributed < t.required);
                return (
                  <>
                    <div className="zone-stage__banner">
                      <span className="zone-stage__icon">{ZONE_ICON[z]}</span>
                      <span><b>{ZONES[z].name}</b><small>{ZONES[z].crisis}</small></span>
                      <span className="zone-stage__ring" style={{ ['--p' as string]: `${p * 360}deg` }}><i>{Math.round(p * 100)}%</i></span>
                    </div>
                    <div className="zone-stage__card">
                      <p><b>{CLIMATE[z].setting}</b> · {ls.icon} {ls.name}</p>
                      {inc && <p className="zone-stage__alert">⚠ {inc.label} — {inc.cause}</p>}
                      <p className="small">{open.length ? `${open.length} restoration task${open.length > 1 ? 's' : ''} open: ${open.slice(0, 2).map((t) => t.label).join(', ')}${open.length > 2 ? '…' : ''}` : 'Every known problem here is fixed — for now.'}</p>
                      <p className="small muted">{state.players.filter((x) => x.zone === z).length} Iba{state.players.filter((x) => x.zone === z).length === 1 ? '' : 's'} here · pressure {Math.round(state.world.pressure[z])}/100</p>
                      {here ? (
                        <button className="btn btn--gold" onClick={() => dispatch({ type: 'nav', screen: 'zone' })}>Enter {ZONES[z].name}</button>
                      ) : canGo ? (
                        <button className="btn btn--gold" disabled={me.energy < travelCost(state, me, z)} onClick={() => dispatch({ type: 'travel', player: me.id, zone: z })}>
                          Travel here · {routeInfo(me.zone, z).name} · ⚡{travelCost(state, me, z)}
                        </button>
                      ) : (
                        <p className="small muted">No direct route from {ZONES[me.zone].name}. Tap regions to look around.</p>
                      )}
                    </div>
                    <div className="zone-stage__nav">
                      <button className="icon-btn" onClick={() => setView({ mode: 'globe', focus: null })} title="Back to the globe" aria-label="Back to the globe">🌐</button>
                      <button className="icon-btn" onClick={() => cycle(-1)} title="Previous zone" aria-label="Previous zone">◀</button>
                      <button className="icon-btn" onClick={() => cycle(1)} title="Next zone" aria-label="Next zone">▶</button>
                      <button className="icon-btn" onClick={() => setView({ mode: 'board', focus: z })} title="Full map" aria-label="Full map">🗺️</button>
                    </div>
                  </>
                );
              })()}
            </div>
          ) : (
            <div className="board-enter">
              <WorldBoard
                state={state} me={{ zone: me.zone, region: me.region }} reachable={near} onZone={go} onRegion={goRegion}
                focus={view.focus} onGlobe={() => setView({ mode: 'globe', focus: null })}
              />
            </div>
          )}
        </div>

        <button className="drawer-tab drawer-tab--left" onClick={() => setDrawer(drawer === 'zones' ? null : 'zones')} aria-expanded={drawer === 'zones'}>
          {drawer === 'zones' ? '◂' : '▸'} Zones
        </button>
        <button className="drawer-tab drawer-tab--right" onClick={() => setDrawer(drawer === 'station' ? null : 'station')} aria-expanded={drawer === 'station'}>
          Station {drawer === 'station' ? '▸' : '◂'}
        </button>

        <Slab title="Zones" className="hub__left drawer">
          <ul className="zone-rows">
            {ZONE_IDS.map((z) => {
              const p = zoneProgress(state.zones[z]);
              const ls = localSeason(state, z);
              const here = z === me.zone;
              const canGo = near.includes(z);
              const cost = canGo ? travelCost(state, me, z) : 0;
              const conds = canGo ? routeConditions(state, me.zone, z) : [];
              const pressure = state.world.pressure[z];
              return (
                <li key={z}>
                  <button className={`zone-row ${here ? 'is-here' : ''}`} onClick={() => go(z)} disabled={!here && !canGo}>
                    <span className="zone-row__main">
                      <b>{ZONES[z].name}</b>
                      <small>{CLIMATE[z].setting} · {ls.icon} {ls.name}</small>
                      <span className="zone-row__meters">
                        <ProgressBar value={p} />
                        <span className="pressure" title={`Environmental pressure ${Math.round(pressure)}/100`}>
                          <span style={{ width: `${pressure}%` }} className={pressure >= 100 ? 'is-critical' : ''} />
                        </span>
                      </span>
                      <small className="zone-row__go">
                        {here ? 'You are here — enter' : canGo ? `${routeInfo(me.zone, z).name} · ⚡${cost}${conds.length ? ` · ${conds.map((c) => c.label).join(', ')}` : ''}` : 'No direct route'}
                      </small>
                    </span>
                    <span className={`tier ${TIER(p)}`}>
                      {state.incidents.active[z] ? '⚠' : state.zones[z].reachedFull ? '★' : `${Math.round(p * 100)}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="hub__log">
            <h4>Recent</h4>
            <LogFeed n={4} />
          </div>
        </Slab>

        <div className="hub__hud">
          <EarthHealth />
        </div>
        {view.mode === 'board' && <div className="flows-legend">
          {flowsLive.length === 0 ? (
            <span>No pollution is crossing between zones right now.</span>
          ) : (
            flowsLive.slice(0, 4).map(({ f, amt }) => (
              <span key={f.from + f.to + f.what} title={f.cause}>
                <i style={{ background: FLOW_COLOR[f.what], opacity: 0.4 + amt }} /> {f.what} {ZONES[f.from].name} → {ZONES[f.to].name}
              </span>
            ))
          )}
        </div>}

        <Slab title="Restoration Station" className="hub__right drawer">
          <StationPanel />
          <HomePanel />
        </Slab>
      </main>
    </Frame>
  );
}
