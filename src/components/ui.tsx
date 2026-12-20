import { useEffect, useRef, useState, type ReactNode } from 'react';
import { earthProgress, mePlayer, pct, roleOf, roleProgress, useGame, stuckOnContinent } from '../game/store';
import { saveGame } from '../game/save';
import { MAX_ENERGY, ROLE_TARGET, SESSION_TARGET_MS } from '../data/balance';
import { MATERIALS, MATERIAL_IDS, ZONE_IDS } from '../data/content';
import { SEASON_ICON, SEASON_NAMES } from '../data/world';
import { capacity, carried } from '../game/world';

/** Fired when the 🌍 button is pressed while the planet screen is already open. */
export const PLANET_VIEW_EVENT = 'hibatat:planet-view';

export const fmt = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Deep-space backdrop with soft distant planets and drifting motes. */
export function Space({ variant = 'night' }: { variant?: 'night' | 'dawn' | 'earth' }) {
  // The painted starfield with Earth at its heart (Iba select and lobby).
  if (variant === 'earth') return <div className="space space--earth" aria-hidden />;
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

/** The big green tick for anything finished: cleared mini-games and completed tasks. */
export function TickBadge({ label, small = false }: { label?: string; small?: boolean }) {
  return (
    <span className={`tick-badge ${small ? 'tick-badge--sm' : ''}`} role="img" aria-label={label ?? 'Done'}>
      <svg viewBox="0 0 24 24" aria-hidden><path d="M5 12.5l4.2 4.2L19 7" /></svg>
      {label && <b>{label}</b>}
    </span>
  );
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
  const load = carried(me), cap = capacity(me);
  return (
    <header className="hud">
      {/* Three columns: you on the left, Earth health dead centre, clock and buttons on the right. */}
      <div className="hud__left">
      <div className="hud__me">
        {/* Your portrait doubles as the way home: save, then back to the main menu (Continue resumes). */}
        <button
          className="hud__face-btn" title="Main menu" aria-label="Back to the main menu"
          onClick={() => { saveGame(state); dispatch({ type: 'nav', screen: 'menu' }); }}
        >
          <img src={`/ibas/${me.iba}.png`} alt="" className="hud__face" />
        </button>
        <div className="hud__id">
          <strong>{me.iba[0].toUpperCase() + me.iba.slice(1)}</strong>
          <Hearts n={me.hearts} />
        </div>
        <div className="hud__vitals">
          <label title="Energy: spent travelling and climbing. It only comes back when you make camp.">
            <span>⚡</span><ProgressBar value={me.energy / MAX_ENERGY} tone="gold" /><em>{Math.floor(me.energy)}</em>
          </label>
          {/* Your progress: your role's resource. Everything you collect also fills Earth health. */}
          <label title={`Your role: ${roleOf(me).name}. ${roleOf(me).does} — win mini-games and add materials to collect it. Everything you collect fills Earth health for the whole team.`}>
            <span>{roleOf(me).icon}</span><ProgressBar value={roleProgress(me)} tone="leaf" /><em>{Math.min(me.collected ?? 0, ROLE_TARGET)}/{ROLE_TARGET}</em>
          </label>
        </div>
      </div>
      <div className="hud__coins" title="Universal points">
        <i className="coin" /> {me.points}
      </div>
      <Backpack load={load} cap={cap} inventory={me.inventory} />
      </div>
      <div className="hud__center">
        <EarthHealth compact />
      </div>
      <div className="hud__right">
        <EventChip />
        <span className="clock" title={`Target session length is about ${Math.round(SESSION_TARGET_MS / 60_000)} minutes`}>{fmt(Math.min(elapsed, SESSION_TARGET_MS))}<small> / {fmt(SESSION_TARGET_MS)}</small></span>
        {import.meta.env.DEV && <DevTools />}
        <button className="icon-btn" onClick={() => dispatch({ type: 'nav', screen: 'guide' })} title="Field guide" aria-label="Field guide">📖</button>
        {/* No globe while you're finishing a continent: it comes back once the continent is saved. */}
        {!stuckOnContinent(state) && <button
          className="icon-btn" title="Planet view" aria-label="Planet view"
          onClick={() => {
            // Already on the planet screen (e.g. looking at one island)? Fly back out to the whole globe.
            if (state.screen === 'map') window.dispatchEvent(new Event(PLANET_VIEW_EVENT));
            else dispatch({ type: 'nav', screen: 'map' });
          }}
        >🌍</button>}
      </div>
    </header>
  );
}

/** The backpack: one button with your item count; the materials drop down beneath it. */
function Backpack({ load, cap, inventory }: { load: number; cap: number; inventory: Record<string, number> }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const count = MATERIAL_IDS.reduce((n, m) => n + inventory[m], 0);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', away); window.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="backpack" ref={box}>
      <button className={`backpack__btn ${open ? 'is-open' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="true" title="Backpack">
        <span className="backpack__icon">🎒</span>
        {count > 0 && <b className="backpack__count">{count}</b>}
        <span className="backpack__caret">▾</span>
      </button>
      {open && (
        <div className="backpack__menu" role="menu">
          <div className="backpack__head">
            <strong>Backpack</strong>
            <span title="Pack weight: heavier loads make every step cost more">{load}/{cap} weight</span>
          </div>
          <ProgressBar value={load / cap} tone={load / cap > 0.85 ? 'ember' : 'sky'} />
          <ul>
            {MATERIAL_IDS.map((m) => (
              <li key={m} className={inventory[m] ? '' : 'is-empty'}>
                <span className="backpack__item">{MATERIALS[m].icon}</span>
                <span className="backpack__name"><b>{MATERIALS[m].name}</b><small>{MATERIALS[m].use}</small></span>
                <span className="backpack__qty">×{inventory[m]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Earth health: the shared restoration of all six zones. Compact form sits in the top bar. */
export function EarthHealth({ compact = false }: { compact?: boolean }) {
  const { state } = useGame();
  const health = earthProgress(state);
  const bloomed = ZONE_IDS.filter((z) => state.zones[z].reachedFull).length;
  if (compact) {
    return (
      <div className="eh" title={`Earth health, the team's shared meter: the regions' games and tasks, plus what every Iba collects for their role (★ = regions saved).\n${state.players.map((p) => `${roleOf(p).icon} ${p.id[0].toUpperCase() + p.id.slice(1)} — ${roleOf(p).name} ${Math.min(p.collected ?? 0, ROLE_TARGET)}/${ROLE_TARGET}`).join('\n')}`}>
        <span className="season-pill">{SEASON_ICON[state.world.season]} {SEASON_NAMES[state.world.season]}</span>
        <div className="eh__main">
          <span className="eh__label">Earth health</span>
          <div className="earth-health__bar"><div style={{ width: `${health * 100}%` }} /></div>
        </div>
        <span className="eh__pct">{pct(health)}<small>%</small></span>
        <span className="season-pill">★ {bloomed}/6</span>
      </div>
    );
  }
  return (
    <div className="earth-health">
      <span className="earth-health__label">Earth health</span>
      <div className="earth-health__bar"><div style={{ width: `${health * 100}%` }} /></div>
      <div className="earth-health__row">
        <span className="season-pill">{SEASON_ICON[state.world.season]} {SEASON_NAMES[state.world.season]}</span>
        <span className="earth-health__big">{pct(health)}<small>%</small></span>
        <span className="season-pill">★ {bloomed}/6 saved</span>
      </div>
    </div>
  );
}

export function LogFeed({ n = 5 }: { n?: number }) {
  const { state } = useGame();
  // In an online game, other players' "You…" lines are theirs: show only news for everyone and your own.
  const recent = state.log.filter((l) => !l.who || l.who === state.me).slice(-n).reverse();
  return (
    <ul className="logfeed" aria-live="polite">
      {recent.map((l) => (
        <li key={l.id} className={`logfeed__item logfeed__item--${l.tone}`}>{l.text}</li>
      ))}
    </ul>
  );
}

const EVENT_NAMES = { resourceShift: '🏜️ Resource Shift' };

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
          <button className="btn btn--sm" onClick={() => dispatch({ type: 'grantPoints', player: me.id, points: 100 })}>+100 points</button>
          <button className="btn btn--sm" onClick={() => dispatch({ type: 'devSkipSeason' })}>Next season</button>
          <button className="btn btn--sm" onClick={() => dispatch({ type: 'devRefill' })}>Refill stock & energy</button>
        </span>
      )}
    </span>
  );
}
