import { useCallback, useEffect, useReducer, useRef } from 'react';
import { saveGame } from './game/save';
import { GameCtx, initialState, type Action } from './game/store';
import type { GameState } from './game/types';
import { useSimulation } from './game/bots';
import { ClickButton, MuteButton, useMusic } from './game/music';
import { saveClickPref, setSfxEnabled } from './game/sfx';
import { ALL_DOWNED_MS } from './data/balance';
import { CharacterSelect, HowTo, MainMenu, Settings } from './screens/Menu';
import { Lobby } from './screens/Lobby';
import { WorldMap } from './screens/WorldMap';
import { ZoneView } from './screens/ZoneView';
import { ActivityHost } from './minigames/Shell';
import { EndScreen } from './screens/End';
import { FieldGuide } from './screens/FieldGuide';
import { DownedOverlay, allDownedSince } from './screens/Overlays';
import { SocialDock } from './components/Social';
import { Banners, Incoming } from './components/Notifications';
import { Prompts } from './components/Prompts';
import { initialRoot, rootReducer } from './net/seats';
import { NetCtx, useHostSession } from './net/link';
import { GuestApp } from './net/Guest';

/** Opened from an invite link (?join=code): play in a friend's game. Otherwise this browser hosts. */
export default function App() {
  const code = new URLSearchParams(location.search).get('join');
  return code ? <GuestApp code={code} /> : <HostApp />;
}

/** The host: runs the world, the simulated Ibas, saving, and the invite link for friends. */
function HostApp() {
  const [root, send] = useReducer(rootReducer, undefined, () => initialRoot(initialState()));
  const state = root.game;
  const dispatch = useCallback((a: Action) => send({ type: 'local', a }), []);
  const online = Object.keys(root.seats).length > 0;
  // A friend mid-game or answering an SOS isn't disturbed by the simulated Ibas.
  const seats = useRef(root.seats);
  seats.current = root.seats;
  const busy = useCallback((id: string) => {
    const s = seats.current[id];
    return !!s && (s.screen === 'activity' || !!s.helping);
  }, []);
  useSimulation(state, dispatch, { online, busy: online ? (id) => (id === state.me ? state.screen === 'activity' || !!state.helping : busy(id)) : undefined });
  const invite = useHostSession(root, send);

  // Save progress every couple of seconds while playing, and when the tab is hidden or closed.
  const latest = useRef(state);
  latest.current = state;
  const lastSave = useRef(0);
  useEffect(() => {
    if (Date.now() - lastSave.current < 2000 && state.screen !== 'end') return;
    lastSave.current = Date.now();
    saveGame(state);
  }, [state]);
  useEffect(() => {
    const flush = () => saveGame(latest.current);
    const onHide = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => { window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', onHide); };
  }, []);
  // Dev-only handle for automated playtesting.
  if (import.meta.env.DEV) (window as unknown as { __game: unknown; __root: unknown }).__game = { state, dispatch };
  if (import.meta.env.DEV) (window as unknown as { __root: unknown }).__root = root;

  const since = allDownedSince(state);
  useEffect(() => {
    if (since && state.now - since > ALL_DOWNED_MS && state.screen !== 'end') dispatch({ type: 'endGame', reason: 'downed' });
  }, [since, state.now, state.screen, dispatch]);

  return (
    <NetCtx.Provider value={{ invite, lobby: root.lobby }}>
      <GameShell state={state} dispatch={dispatch} />
    </NetCtx.Provider>
  );
}

const SCREENS = {
  menu: MainMenu,
  howto: HowTo,
  settings: Settings,
  select: CharacterSelect,
  lobby: Lobby,
  map: WorldMap,
  zone: ZoneView,
  activity: ActivityHost,
  guide: FieldGuide,
  end: EndScreen,
};

/** Draws the game for whoever is playing on this device: the host, or a friend in the host's game. */
export function GameShell({ state, dispatch }: { state: GameState; dispatch: (a: Action) => void }) {
  useMusic(state);
  // The corner mute button silences everything; Settings can also turn off just the sound effects.
  const clicks = state.settings.clicks !== false;
  useEffect(() => setSfxEnabled(state.settings.sound && state.settings.music !== false, clicks), [state.settings.sound, state.settings.music, clicks]);
  useEffect(() => saveClickPref(clicks), [clicks]);
  const Screen = SCREENS[state.screen];
  return (
    <GameCtx.Provider value={{ state, dispatch }}>
      <div className={`app ${state.settings.reducedMotion ? 'reduce-motion' : ''}`}>
        <Screen key={state.screen === 'activity' ? state.activeActivity : state.screen} />
        <MuteButton on={state.settings.music !== false} onToggle={() => dispatch({ type: 'settings', patch: { music: state.settings.music === false } })} />
        <ClickButton on={clicks} onToggle={() => dispatch({ type: 'settings', patch: { clicks: !clicks } })} />
        {state.startedAt && !['end', 'menu', 'howto', 'settings', 'select', 'lobby'].includes(state.screen) && (
          <>
            <Banners />
            <Incoming />
            <SocialDock />
            <DownedOverlay />
            <Prompts />
          </>
        )}
      </div>
    </GameCtx.Provider>
  );
}
