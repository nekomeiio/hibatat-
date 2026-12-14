import { useEffect } from 'react';
import { useGame } from '../game/store';
import type { Banner } from '../game/types';
import { incomingRequests, incomingTrades, RequestCard, TradeCard } from './Social';

const BANNER_MS = 8_000;
/** Older announcements stay in the Recent log; only the newest two are on screen at once. */
const MAX_VISIBLE = 2;

const ICON: Record<Banner['kind'], string> = {
  resourceShift: '🏜️',
  shiftingEarth: '🌋',
  greatExchange: '🌀',
  incident: '⚠️',
  eventEnd: '🌤️',
  season: '🍃',
  wildlife: '🐾',
};

/** Distinct, dismissible announcements for incidents and each major event. */
export function Banners() {
  const { state, dispatch } = useGame();
  const live = state.banners.filter((b) => state.now - b.at < BANNER_MS).slice(-MAX_VISIBLE);
  useEffect(() => {
    const stale = state.banners.filter((b) => state.now - b.at >= BANNER_MS);
    stale.forEach((b) => dispatch({ type: 'dismissBanner', id: b.id }));
  }, [state.now, state.banners, dispatch]);
  if (!live.length) return null;
  return (
    <div className="banners" aria-live="assertive">
      {live.map((b) => (
        <div key={b.id} className={`banner banner--${b.kind}`} role="status">
          <span className="banner__icon">{ICON[b.kind]}</span>
          <div>
            <strong>{b.title}</strong>
            <p>{b.body}</p>
          </div>
          <button className="banner__close" onClick={() => dispatch({ type: 'dismissBanner', id: b.id })} aria-label="Dismiss">✕</button>
        </div>
      ))}
    </div>
  );
}

/** Pop-up cards for incoming activity requests and trading requests. */
export function Incoming() {
  const { state } = useGame();
  if (state.screen === 'activity') return null;
  const reqs = incomingRequests(state).slice(-2);
  const trades = incomingTrades(state).slice(-2);
  if (!reqs.length && !trades.length) return null;
  return (
    <div className="incoming">
      {reqs.map((r) => <RequestCard key={`r${r.id}`} id={r.id} />)}
      {trades.map((t) => <TradeCard key={`t${t.id}`} id={t.id} />)}
    </div>
  );
}
