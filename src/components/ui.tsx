import { useState, type ReactNode } from 'react';
import { useGame, mePlayer } from '../game/store';
import { MAX_ENERGY, SESSION_TARGET_MS } from '../data/balance';
import { MATERIALS, MATERIAL_IDS, ZONE_IDS } from '../data/content';
import { SEASON_ICON, SEASON_NAMES } from '../data/world';
import { capacity, carried, localSeason } from '../game/world';
import { zoneProgress } from '../game/helpers';

export const fmt = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Deep-space backdrop with soft distant planets and drifting motes. */
export function Space({ variant = 'night' }: { variant?: 'night' | 'dawn' }) {
  return (
    <div className={`space space--${variant}`} aria-hidden>
      <span className="space__planet space__planet--a" />
      <span className="space__planet space__planet--b" />
      <span className="space__planet space__planet--c" />
      <span className="space__rays" />
      {Array.from({ length: 48 }, (_, i) => (
        <span
          key={i}
          className="mote"
          style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 100}%`, animationDelay: `${(i % 9) * 0.7}s`, opacity: 0.25 + (i % 4) * 0.15 }}
        />
      ))}
    </div>
  );
}

/** The ornate brass-and-wood frame that holds every in-game screen. */
export function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="frame">
      <div className="frame__inner">{children}</div>
      <span className="frame__corner frame__corner--tl" />
      <span className="frame__corner frame__corner--tr" />
      <span className="frame__corner frame__corner--bl" />
      <span className="frame__corner frame__corner--br" />
      <span className="frame__crest frame__crest--top" />
      <span className="frame__crest frame__crest--bottom" />
    </div>
  );
}

/** A dark inset panel with an engraved heading. */
export function Slab({ title, children, className = '', action }: { title?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={`slab ${className}`}>
      {title && (
        <header className="slab__head">
          <h3>{title}</h3>
          {action}
        </header>
      )}
      <div className="slab__body">{children}</div>
    </section>
  );
}

/** A parchment card, used for dialogs and readable content. */
export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`parch ${className}`}>{children}</div>;
}

export function Hearts({ n }: { n: number }) {
  return (
    <span className="hearts" aria-label={`${n} hearts`}>
      {n === 0 ? <i className="heart heart--empty" /> : Array.from({ length: Math.min(n, 6) }, (_, i) => <i key={i} className="heart" />)}
      {n > 6 && <small>+{n - 6}</small>}
    </span>
  );
}

export function ProgressBar({ value, tone = 'leaf' }: { value: number; tone?: 'leaf' | 'sky' | 'gold' | 'ember' }) {
  return (
    <div className={`bar bar--${tone}`} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="bar__fill" style={{ width: `${Math.min(100, value * 100)}%` }} />
    </div>
  );
}

/** Persistent top bar: who you are, vitals, purse, pack, season and clock. */
export function Hud() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state);
  if (!me || !state.startedAt) return null;
  const elapsed = state.now - state.startedAt;
  const ls = localSeason(state, me.zone);
  const load = carried(me), cap = capacity(me);
  return (
    <header className="hud">
      <div className="hud__me">
        <img src={`/ibas/${me.iba}.png`} alt="" className="hud__face" />
        <div className="hud__id">
          <strong>{me.iba[0].toUpperCase() + me.iba.slice(1)}</strong>
          <Hearts n={me.hearts} />
        </div>
        <div className="hud__vitals">
          <label title="Energy: spent travelling and climbing; recovers slowly, or quickly by making camp">
            <span>⚡</span><ProgressBar value={me.energy / MAX_ENERGY} tone="gold" /><em>{Math.floor(me.energy)}</em>
          </label>
          <label title="Pack weight: heavier loads make every step cost more">
            <span>🎒</span><ProgressBar value={load / cap} tone={load / cap > 0.85 ? 'ember' : 'sky'} /><em>{load}/{cap}</em>
          </label>
        </div>
      </div>
      <div className="hud__coins" title="Universal points">
        <i className="coin" /> {me.points}
      </div>
      <div className="hud__pack">
        {MATERIAL_IDS.map((m) => (
          <span key={m} className={`pack-slot ${me.inventory[m] ? '' : 'is-empty'}`} title={`${MATERIALS[m].name} — ${MATERIALS[m].use}`}>
            {MATERIALS[m].icon}<b>{me.inventory[m]}</b>
          </span>
        ))}
      </div>
      <div className="hud__right">
        <EventChip />
        <span className="season-chip" title={ls.note}>{ls.icon} {ls.name}</span>
        <span className="clock" title="Target session length is about 35 minutes">{fmt(elapsed)}<small> / {fmt(SESSION_TARGET_MS)}</small></span>
        {import.meta.env.DEV && <DevTools />}
        <button className="icon-btn" onClick={() => dispatch({ type: 'nav', screen: 'guide' })} title="Field guide">📖</button>
        <button className="icon-btn" onClick={() => dispatch({ type: 'nav', screen: 'map' })} title="Planet view">🌍</button>
      </div>
    </header>
  );
}

/** "Earth health" strip across the top of the planet view. */
export function EarthHealth() {
  const { state } = useGame();
  const health = ZONE_IDS.reduce((s, z) => s + zoneProgress(state.zones[z]), 0) / ZONE_IDS.length;
  return (
    <div className="earth-health">
      <span className="earth-health__label">Earth health</span>
      <div className="earth-health__bar"><div style={{ width: `${health * 100}%` }} /></div>
      <div className="earth-health__row">
        <span className="season-pill">{SEASON_ICON[state.world.season]} {SEASON_NAMES[state.world.season]}</span>
        <span className="earth-health__big">{Math.round(health * 100)}<small>%</small></span>
        <span className="season-pill">★ {ZONE_IDS.filter((z) => state.zones[z].reachedFull).length}/6 bloomed</span>
      </div>
    </div>
  );
}

export function LogFeed({ n = 5 }: { n?: number }) {
  const { state } = useGame();
  const recent = state.log.slice(-n).reverse();
  return (
    <ul className="logfeed" aria-live="polite">
      {recent.map((l) => (
        <li key={l.id} className={`logfeed__item logfeed__item--${l.tone}`}>{l.text}</li>
      ))}
    </ul>
  );
}

const EVENT_NAMES = { resourceShift: '🏜️ Resource Shift', shiftingEarth: '🌋 Shifting Earth', greatExchange: '🌀 Great Exchange' };

export function EventChip() {
  const { state } = useGame();
  const ev = state.events.active;
  if (!ev) return null;
  const detail = ev.kind === 'resourceShift' ? ` · no ${MATERIALS[ev.material].icon}` : '';
  return <span className={`event-chip event-chip--${ev.kind}`}>{EVENT_NAMES[ev.kind]}{detail} · {fmt(ev.until - state.now)}</span>;
}

/** Development-only controls for demoing the dynamic systems. */
function DevTools() {
  const { state, dispatch } = useGame();
  const [open, setOpen] = useState(false);
  const me = mePlayer(state)!;
  return (
    <span className="dev">
      <button className="icon-btn" onClick={() => setOpen(!open)} title="Developer tools">🛠</button>
      {open && (
        <span className="dev__menu">
          <strong>Dev tools</strong>
          <button className="btn btn--sm" onClick={() => dispatch({ type: 'forceIncident', zone: me.zone })}>Incident here</button>
          <button className="btn btn--sm" onClick={() => dispatch({ type: 'forceEvent', kind: 'resourceShift' })}>Resource Shift</button>
          <button className="btn btn--sm" onClick={() => dispatch({ type: 'forceEvent', kind: 'shiftingEarth' })}>Shifting Earth</button>
          <button className="btn btn--sm" onClick={() => dispatch({ type: 'forceEvent', kind: 'greatExchange' })}>Great Exchange</button>
          <button className="btn btn--sm" onClick={() => dispatch({ type: 'grantPoints', player: me.id, points: 100 })}>+100 points</button>
          <button className="btn btn--sm" onClick={() => dispatch({ type: 'devSkipSeason' })}>Next season</button>
          <button className="btn btn--sm" onClick={() => dispatch({ type: 'devRefill' })}>Refill stock & energy</button>
        </span>
      )}
    </span>
  );
}
