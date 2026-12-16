import { useEffect, useRef } from 'react';
import type { GameState } from './types';

/** The opener plays on the menus; once the Ibas launch, the in-game tracks play one after another, round and round. */
const OPENER = '/music/we-come-in-peace.mp3';
const PLAYLIST = ['/music/aliens-are-lonely-too.mp3', '/music/magic-mushrooms.mp3', '/music/devon-rea.mp3'];
const VOLUME = 0.45;
const FADE_MS = 900;

/** Muting is remembered on this device, across games. */
const MUTE_KEY = 'hibatat-music-muted';
export const musicPref = () => { try { return localStorage.getItem(MUTE_KEY) !== '1'; } catch { return true; } };
const saveMusicPref = (on: boolean) => { try { localStorage.setItem(MUTE_KEY, on ? '0' : '1'); } catch { /* storage unavailable: just this session */ } };

const MENU_SCREENS: GameState['screen'][] = ['menu', 'howto', 'settings', 'select', 'lobby'];
/** Which music belongs on this screen. The Field Guide counts as a menu only when opened from the menu, before a game starts. */
export const musicFor = (s: Pick<GameState, 'screen' | 'startedAt'>): 'opener' | 'game' =>
  MENU_SCREENS.includes(s.screen) || (s.screen === 'guide' && !s.startedAt) ? 'opener' : 'game';

/** Ease an element's volume to a target, pausing it once it's silent. A new fade on the same element replaces the old one. */
const fades = new WeakMap<HTMLAudioElement, number>();
function fadeTo(el: HTMLAudioElement, to: number) {
  const id = (fades.get(el) ?? 0) + 1;
  fades.set(el, id);
  const from = el.volume, start = performance.now();
  if (to > 0 && el.paused) el.play().catch(() => {});
  const step = (t: number) => {
    if (fades.get(el) !== id) return;
    const k = Math.min(1, (t - start) / FADE_MS);
    el.volume = Math.min(1, Math.max(0, from + (to - from) * k));
    if (k < 1) requestAnimationFrame(step);
    else if (to === 0) el.pause();
  };
  requestAnimationFrame(step);
}

export function useMusic(state: Pick<GameState, 'screen' | 'startedAt' | 'settings'>) {
  const which = musicFor(state);
  const on = state.settings.music !== false;
  const players = useRef<{ opener: HTMLAudioElement; game: HTMLAudioElement; track: number } | null>(null);
  // Browsers only allow sound after the player has clicked or pressed a key.
  const unlocked = useRef(false);
  const want = useRef({ which, on });
  want.current = { which, on };

  const apply = () => {
    const p = players.current;
    if (!p || !unlocked.current) return;
    const { which: w, on: o } = want.current;
    fadeTo(p.opener, o && w === 'opener' ? VOLUME : 0);
    fadeTo(p.game, o && w === 'game' ? VOLUME : 0);
  };

  useEffect(() => {
    const opener = new Audio(OPENER);
    opener.loop = true; opener.volume = 0;
    const game = new Audio(PLAYLIST[0]);
    game.volume = 0;
    const p = { opener, game, track: 0 };
    // When a track ends, the next one starts; after the last, back to the first.
    game.addEventListener('ended', () => {
      p.track = (p.track + 1) % PLAYLIST.length;
      game.src = PLAYLIST[p.track];
      game.play().catch(() => {});
    });
    players.current = p;
    const unlock = () => {
      if (unlocked.current) return;
      unlocked.current = true;
      apply();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      opener.pause(); game.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(apply, [which, on]);
  useEffect(() => saveMusicPref(on), [on]);
}

/** Turns just the button click sounds on or off; sits beside the mute button on every screen. */
export function ClickButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button className={`mute-btn mute-btn--clicks ${on ? '' : 'is-off'}`} onClick={onToggle} aria-pressed={!on} aria-label={on ? 'Turn click sounds off' : 'Turn click sounds on'} title={on ? 'Turn click sounds off' : 'Turn click sounds on'}>
      <span aria-hidden>👆</span>
    </button>
  );
}

/** The speaker button in the corner of every screen: mutes the music and the sound effects. */
export function MuteButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button className="mute-btn" onClick={onToggle} aria-pressed={!on} aria-label={on ? 'Mute sound' : 'Unmute sound'} title={on ? 'Mute sound' : 'Unmute sound'}>
      {on ? '🔊' : '🔇'}
    </button>
  );
}
