import { useEffect, useRef, useState } from 'react';
import { lockedOut, mePlayer, openInZone, pct, regionProgress, stepsLeft, tasksLeft, useGame, zoneSaved } from '../game/store';
import type { ZoneId } from '../game/types';
import { ZONES, ZONE_IDS } from '../data/content';
import { travelCost, travelLabel } from '../game/world';
import { Globe } from '../components/Globe';
import { ZONE_ICON, ZoneDiorama } from '../components/ZoneDiorama';
import { StationPanel } from '../components/Station';
import { Frame, Hud, LogFeed, PLANET_VIEW_EVENT, Slab } from '../components/ui';

export function WorldMap() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  // Every zone can be reached; far ones just cost more energy.
  const reach = ZONE_IDS.filter((z) => z !== me.zone);
  const [drawer, setDrawer] = useState<'zones' | 'station' | null>(null);
  // Arriving straight from "Launch to Earth": fade in from black and pull the camera in on the globe.
  const arriving = useRef(!!state.startedAt && state.now - state.startedAt < 2500).current;
  // The planet view opens on the spinning globe; clicking a zone shows it alone, as a floating-island diorama.
  const [view, setView] = useState<{ mode: 'globe' | 'zone'; focus: ZoneId | null; returnFrom?: ZoneId | null; landing?: boolean }>({ mode: 'globe', focus: null });
  // Camera transitions: clouds rush past the lens to cover the switch between globe and island.
  const [clouds, setClouds] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const rushClouds = () => { const k = Date.now(); setClouds(k); setTimeout(() => setClouds((c) => (c === k ? null : c)), 1400); };
  const backToGlobe = () => {
    if (leaving || view.mode === 'globe') return;
    const from = view.focus;
    setLeaving(true);
    rushClouds();
    setTimeout(() => { setLeaving(false); setView({ mode: 'globe', focus: null, returnFrom: from }); }, 520);
  };
  // The HUD's 🌍 button: from an island, fly back out to the globe.
  const back = useRef(backToGlobe);
  back.current = backToGlobe;
  useEffect(() => {
    const onPlanet = () => back.current();
    window.addEventListener(PLANET_VIEW_EVENT, onPlanet);
    return () => window.removeEventListener(PLANET_VIEW_EVENT, onPlanet);
  }, []);
  const order = ZONE_IDS;
  const cycle = (d: number) => view.focus && setView({ mode: 'zone', focus: order[(order.indexOf(view.focus) + d + order.length) % order.length] });
  /** Go into a zone: travel there first if you're elsewhere. */
  const go = (z: ZoneId) => {
    if (lockedOut(state, z)) return;
    if (z !== me.zone) dispatch({ type: 'travel', player: me.id, zone: z });
    dispatch({ type: 'nav', screen: 'zone' });
  };
  const gamesLabel = (z: ZoneId) => {
    const g = openInZone(state, z).length, t = tasksLeft(state, z).length;
    return zoneSaved(state, z) ? '✓ Region saved' : [g && `${g} game${g > 1 ? 's' : ''}`, t && `${t} task${t > 1 ? 's' : ''}`].filter(Boolean).join(' · ') + ' left';
  };
  const lockName = state.lockedZone ? ZONES[state.lockedZone].name : '';

  return (
    <Frame>
      <Hud />
      <main className={`hub ${drawer ? `is-${drawer}-open` : ''}`}>
        {clouds && (
          <div className="cloud-rush" key={clouds} aria-hidden>
            {[[-30, -18], [26, -24], [-38, 20], [34, 22], [0, -34], [-6, 30], [44, -2], [-46, 0], [10, 6]].map(([dx, dy], i) => (
              <i key={i} style={{ ['--dx' as string]: `${dx}vmin`, ['--dy' as string]: `${dy}vmin`, animationDelay: `${(i % 4) * 0.06}s` }} />
            ))}
            <b />
          </div>
        )}
        {arriving && <div className="launch-fade" aria-hidden />}
        <div className="board-wrap">
          {view.mode === 'globe' ? (
            <Globe
              key={view.returnFrom ?? 'globe'}
              state={state} meZone={me.zone} arriving={arriving && !view.returnFrom} returnFrom={view.returnFrom ?? null} onClouds={rushClouds}
              onEnter={(focus) => setView({ mode: 'zone', focus, landing: true })}
            />
          ) : view.focus ? (
            <div className={`zone-stage paint ${view.landing ? 'is-landing' : ''} ${leaving ? 'is-leaving' : ''}`}>
              <ZoneDiorama state={state} zone={view.focus} meId={me.id} onEnter={() => view.focus && (view.focus === me.zone || me.energy >= travelCost(state, me, view.focus)) && go(view.focus)} />
              {(() => {
                const z = view.focus!;
                const p = regionProgress(state, z);
                const inc = state.incidents.active[z];
                const here = z === me.zone;
                const canGo = reach.includes(z);
                const done = zoneSaved(state, z);
                const shut = lockedOut(state, z);
                return (
                  <>
                    <div className="zone-stage__banner">
                      <span className="zone-stage__icon">{ZONE_ICON[z]}</span>
                      <span><b>{ZONES[z].name}</b><small>{ZONES[z].crisis}</small></span>
                      <span className="zone-stage__ring" style={{ ['--p' as string]: `${p * 360}deg` }}><i>{pct(p)}%</i></span>
                    </div>
                    <div className="zone-stage__card">
                      {inc && <p className="zone-stage__alert">⚠ {inc.label}</p>}
                      {/* One button: travel there if needed and go straight to the games. */}
                      <button className={`btn btn--lg ${done ? 'btn--saved' : 'btn--gold'}`} disabled={shut || (!here && (!canGo || me.energy < travelCost(state, me, z)))} onClick={() => go(z)}>
                        {done ? '✓ Region saved' : shut ? '🔒 Locked' : 'Start game'}
                      </button>
                      {shut ? <p className="zone-stage__games">Finish {lockName} first</p> : !done && <p className="zone-stage__games">{gamesLabel(z)}</p>}
                      {!state.lockedZone && !done && <p className="zone-stage__games zone-stage__warn">Once you start, you stay until it's saved.</p>}
                    </div>
                    <div className="zone-stage__nav">
                      <button className="icon-btn" onClick={backToGlobe} title="Back to the globe" aria-label="Back to the globe">🌐</button>
                      <button className="icon-btn" onClick={() => cycle(-1)} title="Previous zone" aria-label="Previous zone">◀</button>
                      <button className="icon-btn" onClick={() => cycle(1)} title="Next zone" aria-label="Next zone">▶</button>
                    </div>
                  </>
                );
              })()}
            </div>
          ) : null}
        </div>

        <button className="drawer-tab drawer-tab--left" onClick={() => setDrawer(drawer === 'zones' ? null : 'zones')} aria-expanded={drawer === 'zones'}>
          {drawer === 'zones' ? '◂' : '▸'} Zones
        </button>
        <button className="drawer-tab drawer-tab--right" onClick={() => setDrawer(drawer === 'station' ? null : 'station')} aria-expanded={drawer === 'station'}>
          Shop {drawer === 'station' ? '▸' : '◂'}
        </button>

        <Slab title="Zones" className="hub__left drawer">
          <ul className="zone-rows">
            {ZONE_IDS.map((z) => {
              const here = z === me.zone;
              const done = zoneSaved(state, z);
              const shut = lockedOut(state, z);
              const cost = here ? 0 : travelCost(state, me, z);
              return (
                <li key={z}>
                  <button className={`zone-row ${here ? 'is-here' : ''}`} onClick={() => go(z)} disabled={shut || (!here && me.energy < cost)}>
                    <span className="zone-row__main">
                      <b>{ZONES[z].name}</b>
                      <small className="zone-row__go">{shut ? `🔒 Finish ${lockName} first` : here ? 'You are here — enter' : `${travelLabel(state, me, z)} · ⚡${cost}`}</small>
                    </span>
                    <span className={`zone-row__done ${done ? 'is-done' : ''}`}>{done ? '✓' : stepsLeft(state, z)}</span>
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

        <Slab title="Shop" className="hub__right drawer">
          <StationPanel />
        </Slab>
      </main>
    </Frame>
  );
}
