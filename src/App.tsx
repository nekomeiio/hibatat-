import { useEffect, useReducer } from 'react';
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

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  useSimulation(state, dispatch);
  // Dev-only handle for automated playtesting.
  if (import.meta.env.DEV) (window as unknown as { __game: unknown }).__game = { state, dispatch };

  const since = allDownedSince(state);
  useEffect(() => {
    if (since && state.now - since > ALL_DOWNED_MS && state.screen !== 'end') dispatch({ type: 'nav', screen: 'end' });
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
        {state.startedAt && state.screen !== 'end' && (
          <>
            <Banners />
            <Incoming />
            <SocialDock />
            <DownedOverlay />
          </>
        )}
      </div>
    </GameCtx.Provider>
  );
}
