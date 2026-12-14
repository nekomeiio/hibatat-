import { mePlayer, neighbours, useGame, zoneProgress } from '../game/store';
import type { ZoneId } from '../game/types';
import { ZONES, ZONE_IDS } from '../data/content';
import { CLIMATE, FLOWS, FLOW_COLOR } from '../data/world';
import { localSeason, routeConditions, routeInfo, travelCost } from '../game/world';
import { Planet } from '../components/Planet';
import { HomePanel, StationPanel } from '../components/Station';
import { EarthHealth, Frame, Hud, LogFeed, ProgressBar, Slab } from '../components/ui';

const TIER = (p: number) => (p >= 1 ? 't-full' : p >= 0.66 ? 't-high' : p >= 0.33 ? 't-mid' : 't-low');

export function WorldMap() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const near = neighbours(state.routes, me.zone);
  const go = (z: ZoneId) => (z === me.zone ? dispatch({ type: 'nav', screen: 'zone' }) : near.includes(z) && dispatch({ type: 'travel', player: me.id, zone: z }));
  const flowsLive = FLOWS.map((f, i) => ({ f, amt: state.world.flowNow[i] ?? 0 })).filter((x) => x.amt > 0.05);

  return (
    <Frame>
      <Hud />
      <main className="hub">
        <Slab title="Zones" className="hub__left">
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

        <section className="hub__center">
          <EarthHealth />
          <Planet state={state} me={me.zone} reachable={near} onZone={go} />
          <div className="flows-legend">
            {flowsLive.length === 0 ? (
              <span className="muted">No pollution is crossing between zones right now.</span>
            ) : (
              flowsLive.slice(0, 4).map(({ f, amt }) => (
                <span key={f.from + f.to + f.what} title={f.cause}>
                  <i style={{ background: FLOW_COLOR[f.what], opacity: 0.4 + amt }} /> {f.what} {ZONES[f.from].name} → {ZONES[f.to].name}
                </span>
              ))
            )}
          </div>
        </section>

        <Slab title="Restoration Station" className="hub__right">
          <StationPanel />
          <HomePanel />
        </Slab>
      </main>
    </Frame>
  );
}
