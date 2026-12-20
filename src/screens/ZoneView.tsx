import { useEffect, useState } from 'react';
import { activeTask, sosHelper, lockedOut, mePlayer, neighbours, openInZone, pct, regionProgress, stepsDone, stepsLeft, tasksLeft, useGame, zoneSaved } from '../game/store';
import type { ActivityDef, Timing, ZoneId } from '../game/types';
import { ACTIVITIES, MATERIALS, ZONES, ZONE_IDS } from '../data/content';
import { CLIMATE, WILDLIFE } from '../data/world';
import { INCIDENT_SPREAD_MS } from '../data/balance';
import { localSeason, routeConditions, routeInfo, travelCost } from '../game/world';
import { capName, ibaLabel } from '../game/helpers';
import { ZoneScene } from '../components/ZoneScene';
import { StationPanel, TaskList, clock } from '../components/Station';
import { TickBadge } from '../components/ui';
import { Frame, Hearts, Hud, Slab } from '../components/ui';
import { Iba } from '../components/Iba';

export const TIMING_LABEL: Record<Timing, string> = { timed: '⏱ Timed', goal: '🎯 Goal', relaxed: '🌿 Relaxed' };

const ACT_ICON: Record<string, string> = {
  'fish-or-plastic': '🐟', 'whale-cleaning': '🐋', 'water-saving': '💧',
  'waste-sorting': '♻️', 'landfill-escape': '🗑️', 'garbage-monster': '👾',
  'water-carrier': '🏺', 'repair-pump': '🔧',
  'plant-forest': '🌱', 'build-nest': '🪺',
  'save-chicks': '🐧', 'melting-platforms': '❄️', 'ice-stacking': '🧱',
  'chemical-matching': '🧪', 'chemical-tubes': '⚗️', 'grow-garden': '🍅', 'save-soil': '🌾', 'solar-light': '☀️', 'save-pond': '🪝',
};

function ActivityCard({ a }: { a: ActivityDef }) {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const helper = sosHelper(state);
  const busy = !!me.downedAt || !!me.restingUntil;
  const cleared = state.cleared.includes(a.id);
  return (
    <article className={`card card--${a.timing} ${a.implemented ? '' : 'is-soon'} ${cleared ? 'is-cleared' : ''}`}>
      <div className="card__art">
        <span>{ACT_ICON[a.id] ?? '✨'}</span>
        {cleared && <TickBadge label="Cleared" />}
        <em className="card__reward"><i className="coin" />{a.reward}</em>
      </div>
      <div className="card__body">
        <b>{a.name}</b>
        <p>{a.blurb}</p>
        <div className="card__tags">
          <span>{TIMING_LABEL[a.timing]}</span>
          <span>{helper ? `👥 With ${capName(helper)}` : a.coop ? '👥 Co-op' : '👤 Solo'}</span>
          {a.heartOnFail && <span className="is-risk">−♥ on fail</span>}
        </div>
      </div>
      <div className="card__foot">
        {!a.implemented ? (
          <span className="muted">Coming soon</span>
        ) : (
          <button className={`btn btn--sm ${cleared ? 'btn--ghost' : 'btn--gold'}`} disabled={busy} onClick={() => dispatch({ type: 'openActivity', id: a.id })}>{cleared ? 'Play again' : 'Play'}</button>
        )}
      </div>
    </article>
  );
}

/** Objectives and the Shop, in a pop-up instead of a side panel. */
function ZonePanel({ onClose }: { onClose: () => void }) {
  const { state } = useGame();
  const me = mePlayer(state)!;
  const [side, setSide] = useState<'objectives' | 'station'>('objectives');
  const [nearZone, setNearZone] = useState<ZoneId | null>(null);
  const near = neighbours(state.routes, me.zone);
  const objectivesZone = nearZone && near.includes(nearZone) ? nearZone : me.zone;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal" onClick={onClose}>
      <div className="modal__body zone-panel" onClick={(e) => e.stopPropagation()}>
      <Slab title="Objectives & Shop">
        <button className="icon-btn zone-panel__close" onClick={onClose} aria-label="Close">✕</button>
        <div className="tabs">
          <button className={`tab ${side === 'objectives' ? 'is-active' : ''}`} onClick={() => setSide('objectives')}>Objectives</button>
          <button className={`tab ${side === 'station' ? 'is-active' : ''}`} onClick={() => setSide('station')}>Shop</button>
        </div>
        {side === 'objectives' ? (
          <>
            <div className="chips">
              {[me.zone, ...near].map((z) => (
                <button key={z} className={`chip ${objectivesZone === z ? 'is-active' : ''}`} onClick={() => setNearZone(z)}>
                  {z === me.zone ? 'Here' : ZONES[z].name} · {pct(regionProgress(state, z))}%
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
      </div>
    </div>
  );
}

/** Left panel: a small map of the six zones and the routes out of this one. */
function WorldPanel() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const near = neighbours(state.routes, me.zone);
  const busy = !!me.downedAt || !!me.restingUntil;
  const go = (z: ZoneId) => z !== me.zone && !busy && !lockedOut(state, z) && me.energy >= travelCost(state, me, z) && dispatch({ type: 'travel', player: me.id, zone: z });
  const locked = state.lockedZone;
  return (
    <Slab title="World" className="zoneview__left">
      {locked && (
        <div className="lock-note">
          <p className="lock-note__head"><b>{ZONES[locked].name}</b> must be finished before you can travel.</p>
          <p className="lock-note__sub">Still to do</p>
          <ul>
            {openInZone(state, locked).length > 0 && (
              <li><span>Win mini-games</span><em>{openInZone(state, locked).length} left</em></li>
            )}
            {tasksLeft(state, locked).map((t) => (
              <li key={t.id}><span>{t.label}</span><em>{t.required - t.contributed} {MATERIALS[t.material].name.toLowerCase()}</em></li>
            ))}
          </ul>
        </div>
      )}
      <svg viewBox="0 0 100 100" className="mini-map" role="img" aria-label="Map of the six zones">
        {state.routes.map(([a, b]) => {
          const mine = a === me.zone || b === me.zone;
          return <line key={a + b} x1={ZONES[a].pos.x} y1={ZONES[a].pos.y} x2={ZONES[b].pos.x} y2={ZONES[b].pos.y} className={`mini-map__route ${mine ? 'is-mine' : ''}`} />;
        })}
        {ZONE_IDS.map((z) => {
          const { x, y } = ZONES[z].pos;
          const done = zoneSaved(state, z);
          const here = z === me.zone;
          return (
            <g key={z} className={`mini-map__zone ${here ? 'is-here' : ''} ${done ? 'is-done' : ''} ${lockedOut(state, z) ? 'is-locked' : ''}`} onClick={() => go(z)} role="button" tabIndex={0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), go(z))}
              aria-label={`${ZONES[z].name}${here ? ' (you are here)' : ''}${done ? ', saved' : lockedOut(state, z) ? ', locked' : `, ${stepsLeft(state, z)} steps left`}`}>
              <circle cx={x} cy={y} r={here ? 6 : 5} />
              <text x={x} y={y + 1.6} textAnchor="middle" className="mini-map__mark">{done ? '✓' : lockedOut(state, z) ? '🔒' : stepsLeft(state, z)}</text>
              <text x={x} y={y + (y > 70 ? -8 : 11)} textAnchor="middle" className="mini-map__name">{ZONES[z].name}</text>
            </g>
          );
        })}
      </svg>
      {/* While you're locked in, the routes are all shut — the checklist above takes their place. */}
      {!locked && <h4 className="subhead">Routes from here</h4>}
      {!locked && <ul className="routes-out">
        {near.map((z) => {
          const conds = routeConditions(state, me.zone, z);
          const cost = travelCost(state, me, z);
          return (
            <li key={z}>
              <button className="route-btn" disabled={busy || me.energy < cost || lockedOut(state, z)} onClick={() => go(z)}>
                <span><b>{ZONES[z].name}</b><small>{routeInfo(me.zone, z).name}{conds.length ? ` · ${conds.map((c) => c.label).join(', ')}` : ''}</small></span>
                <em>{lockedOut(state, z) ? '🔒' : `⚡${cost}`}</em>
              </button>
            </li>
          );
        })}
      </ul>}
      <p className="muted small">{locked ? 'Routes open once this continent is saved.' : 'Tap any zone on the map to travel there — farther ones cost more energy.'}</p>
    </Slab>
  );
}

/** The continent task whose clock is running, always in view. */
function TaskStrip({ n, of, label, icon, got, need, left, have, onGive, onOpen }: {
  n: number; of: number; label: string; icon: string; got: number; need: number; left: number | null; have: number; onGive: () => void; onOpen: () => void;
}) {
  return (
    <div className={`task-strip ${left !== null && left < 30_000 ? 'is-warn' : ''}`}>
      <span className="task-strip__clock">⏱ {left !== null ? clock(left) : '—'}</span>
      <button className="task-strip__main" onClick={onOpen} title="See all tasks">
        <small>Task {n} of {of}</small>
        <b>{label}</b>
      </button>
      <span className="task-strip__need">{icon} {got}/{need}<small>you have {have}</small></span>
      <button className="btn btn--gold btn--sm" disabled={have < 1} onClick={onGive}>Give {icon}</button>
    </div>
  );
}

/** While you're answering an SOS on someone else's continent. */
function HelpingStrip() {
  const { state, dispatch } = useGame();
  const h = state.helping!;
  const call = state.sos.find((x) => x.id === h.sos);
  const home = state.lockedZone;
  return (
    <div className="task-strip task-strip--sos">
      <span className="task-strip__clock">🆘</span>
      <span className="task-strip__main">
        <small>Answering an SOS{home ? ` · ${ZONES[home].name} clock paused` : ''}</small>
        <b>Helping {call ? capName(call.from) : 'a friend'} in {ZONES[h.zone].name} — wins here help them too</b>
      </span>
      {home && <button className="btn btn--gold btn--sm" onClick={() => dispatch({ type: 'returnHome' })}>Back to {ZONES[home].name}</button>}
    </div>
  );
}

/** Pick one Iba to call for help. */
function SosPicker({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useGame();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const me = mePlayer(state)!;
  const pending = state.sos.find((x) => x.from === me.id && (x.status === 'open' || x.status === 'accepted'));
  return (
    <div className="modal" onClick={onClose}>
      <div className="modal__body zone-panel" role="dialog" aria-modal="true" aria-label="Send an SOS" onClick={(e) => e.stopPropagation()}>
        <Slab title="Send an SOS">
          <button className="icon-btn zone-panel__close" onClick={onClose} aria-label="Close">✕</button>
          <p className="small">Struggling? Call one Iba. They can leave their own continent — even mid-game — to come and help you here.</p>
          {pending ? (
            <p className="note">🆘 {pending.status === 'open' ? `Waiting for ${capName(pending.to)} to answer…` : `${capName(pending.to)} is helping you.`}</p>
          ) : (
            <ul className="ibas">
              {state.players.filter((p) => p.id !== me.id).map((p) => (
                <li key={p.id} className="ibas__row">
                  <Iba id={p.iba} size={34} mood={p.downedAt ? 'downed' : 'idle'} />
                  <span><b>{ibaLabel(state, p.id)}</b><small>{ZONES[p.zone].name}{p.downedAt ? ' · crying' : ''}</small></span>
                  <Hearts n={p.hearts} />
                  <button className="btn btn--sm btn--gold" disabled={!!p.downedAt} onClick={() => { dispatch({ type: 'sendSos', from: me.id, to: p.id }); onClose(); }}>Send SOS</button>
                </li>
              ))}
            </ul>
          )}
        </Slab>
      </div>
    </div>
  );
}

export function ZoneView() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const [panel, setPanel] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const zone = ZONES[me.zone];
  const zs = state.zones[me.zone];
  const health = regionProgress(state, me.zone);
  const ls = localSeason(state, me.zone);
  const inRegion = state.players.filter((p) => p.zone === me.zone);
  const downedHere = inRegion.filter((p) => p.downedAt && p.id !== me.id);
  const incident = state.incidents.active[me.zone];
  const wildHere = WILDLIFE.filter((w) => state.world.wildlife[w.id]?.region === me.region).map((w) => w.id);
  const left = openInZone(state, me.zone).length;
  const tLeft = tasksLeft(state, me.zone).length;
  const saved = zoneSaved(state, me.zone);
  const live = activeTask(state, me.zone);
  const baseTasks = zs.tasks.filter((t) => t.origin === 'base');
  // Games still to win first, then the ones already cleared.
  const acts = ACTIVITIES.filter((a) => a.zone === me.zone).sort((a, b) => Number(state.cleared.includes(a.id)) - Number(state.cleared.includes(b.id)));

  return (
    <Frame>
      <Hud />
      <main className="zoneview zoneview--simple">
        <WorldPanel />
        <section className="zoneview__center">
          <div className="zone-title">
            <div>
              <h2>{zone.name} <span className={`zone-title__done ${saved ? 'is-done' : ''}`}>{saved ? '✓ Region saved' : [left && `${left} game${left > 1 ? 's' : ''}`, tLeft && `${tLeft} task${tLeft > 1 ? 's' : ''}`].filter(Boolean).join(' · ') + ' left'}</span></h2>
              <p>{CLIMATE[me.zone].temperature} · <span title={ls.note}>{ls.icon} {ls.name}</span></p>
            </div>
            <div className="zone-title__actions">
              <button className="btn btn--gold btn--sm btn--icon" onClick={() => setPanel(true)}><i aria-hidden>📋</i> Objectives &amp; Shop</button>
              <button className="btn btn--sm btn--icon btn--sos" onClick={() => setSosOpen(true)} disabled={!!state.helping}><i aria-hidden>🛟</i> SOS</button>
              <button className="btn btn--teal btn--sm btn--icon" disabled={!!me.restingUntil || me.energy >= 99 || !!me.downedAt} onClick={() => dispatch({ type: 'rest', player: me.id })}>
                <i aria-hidden>{me.restingUntil ? '🔥' : '⛺'}</i> {me.restingUntil ? 'Resting…' : 'Make camp'}
              </button>
            </div>
            <div className="ring" style={{ ['--p' as string]: `${health * 360}deg` }}>
              <span>{pct(health)}<small>%</small></span>
              {zs.reachedFull && <i title="Region saved">★</i>}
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

          {state.helping ? <HelpingStrip /> : live && (
            <TaskStrip
              n={baseTasks.indexOf(live) + 1} of={baseTasks.length}
              label={live.label} icon={MATERIALS[live.material].icon} got={live.contributed} need={live.required}
              left={live.deadline ? live.deadline - state.now : null} have={me.inventory[live.material]}
              onGive={() => dispatch({ type: 'contribute', player: me.id, zone: me.zone, task: live.id })}
              onOpen={() => setPanel(true)}
            />
          )}

          <ZoneScene zone={me.zone} region={me.region} health={health} players={inRegion} weather={ls.weather} incident={!!incident} wildlife={wildHere} grown={stepsDone(state, me.zone)} />

          <div className="hand">
            {acts.map((a) => <ActivityCard key={a.id} a={a} />)}
          </div>
        </section>
      </main>
      {panel && <ZonePanel onClose={() => setPanel(false)} />}
      {sosOpen && <SosPicker onClose={() => setSosOpen(false)} />}
    </Frame>
  );
}
