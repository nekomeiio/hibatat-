import { useEffect, useReducer, useRef } from 'react';
import { saveGame } from './game/save';
import { GameCtx, initialState, reducer } from './game/store';
import { useSimulation } from './game/bots';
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

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  useSimulation(state, dispatch);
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
  if (import.meta.env.DEV) (window as unknown as { __game: unknown }).__game = { state, dispatch };

  const since = allDownedSince(state);
  useEffect(() => {
    if (since && state.now - since > ALL_DOWNED_MS && state.screen !== 'end') dispatch({ type: 'endGame', reason: 'downed' });
  }, [since, state.now, state.screen]);

  const screens = {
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
  const Screen = screens[state.screen];

  return (
    <GameCtx.Provider value={{ state, dispatch }}>
      <div className={`app ${state.settings.reducedMotion ? 'reduce-motion' : ''}`}>
        <Screen key={state.screen === 'activity' ? state.activeActivity : state.screen} />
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
