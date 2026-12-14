import { useEffect, useState } from 'react';
import { useGame } from '../game/store';
import { IBAS } from '../data/content';
import { Iba } from '../components/Iba';
import { HomeWorld } from '../components/Planet';
import { Panel, Space } from '../components/ui';

type Item = { label: string; go: () => void };

export function MainMenu() {
  const { state, dispatch } = useGame();
  const go = (screen: typeof state.screen) => dispatch({ type: 'nav', screen });
  const [sel, setSel] = useState(0);
  const [modal, setModal] = useState<'news' | 'quit' | null>(null);
  const items: Item[] = [
    { label: 'Start Game', go: () => go(state.me ? 'lobby' : 'select') },
    { label: 'Choose your Iba', go: () => go('select') },
    { label: 'How to Play', go: () => go('howto') },
    { label: 'Field Guide', go: () => go('guide') },
    { label: 'Settings', go: () => go('settings') },
  ];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modal) return;
      if (e.key === 'ArrowDown') setSel((i) => (i + 1) % items.length);
      if (e.key === 'ArrowUp') setSel((i) => (i - 1 + items.length) % items.length);
      if (e.key === 'Enter') items[sel].go();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="screen menu">
      <Space variant="dawn" />
      <div className="foliage foliage--left" aria-hidden />
      <div className="foliage foliage--right" aria-hidden />

      <h1 className="logo">
        <span>Forever</span>
        <span>Home</span>
      </h1>

      <div className="menu__world">
        <HomeWorld />
        <div className="menu__ibas">
          {IBAS.map((i, n) => (
            <span key={i.id} className="menu__iba" style={{ ['--i' as string]: n }}>
              <Iba id={i.id} size={86} mood={i.id === 'siba' ? 'happy' : 'idle'} />
            </span>
          ))}
        </div>

        <nav className="menu__panel" aria-label="Main menu">
          {items.slice(1).map((it, i) => (
            <button
              key={it.label}
              className={`menu__item ${sel === i + 1 ? 'is-sel' : ''}`}
              onMouseEnter={() => setSel(i + 1)}
              onFocus={() => setSel(i + 1)}
              onClick={it.go}
            >
              {it.label}
            </button>
          ))}
        </nav>
        <button
          className={`menu__start ${sel === 0 ? 'is-sel' : ''}`}
          onMouseEnter={() => setSel(0)}
          onFocus={() => setSel(0)}
          onClick={items[0].go}
        >
          <i /> Start Game <i />
        </button>
      </div>

      <aside className="menu__rail" aria-label="Quick actions">
        <button className="rail-btn" title="News from Earth" onClick={() => setModal('news')}>📣</button>
        <button className="rail-btn" title="Field guide" onClick={() => go('guide')}>🧭</button>
        <button className="rail-btn" title="Settings" onClick={() => go('settings')}>⚙️</button>
        <button className="rail-btn" title="Quit" onClick={() => setModal('quit')}>🚪</button>
      </aside>

      {modal && (
        <div className="modal" onClick={() => setModal(null)}>
          <Panel className="modal__body prose">
            <div onClick={(e) => e.stopPropagation()}>
              {modal === 'news' ? (
                <>
                  <h2>Signal from Earth</h2>
                  <p>
                    The humans are gone. Their cities stand empty, their rivers run strange colours, and the ice at the
                    bottom of the world is cracking. But the forests on the steep ridges survived. The whales still sing
                    in the gulf. Somewhere, a robot is still fixing a pump nobody uses.
                  </p>
                  <p>
                    Six small travellers have landed. Earth will never be perfect again — but it can be <b>home</b>.
                  </p>
                </>
              ) : (
                <>
                  <h2>Leaving already?</h2>
                  <p>The Ibas will keep the porch light on. Close the tab whenever you're ready — your planet will wait.</p>
                </>
              )}
              <div className="row">
                <button className="btn btn--gold" onClick={() => setModal(null)}>Back</button>
              </div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}

export function HowTo() {
  const { dispatch } = useGame();
  return (
    <div className="screen center">
      <Space />
      <Panel className="prose sheet">
        <h2>How to play</h2>
        <ol>
          <li><b>Explore.</b> Each zone has three regions. Moving costs <b>⚡ energy</b> — more on sand, mud, ice and slopes, and more when your pack is heavy. Make camp to recover.</li>
          <li><b>Play activities.</b> Activities happen in a specific region. Some are timed, some have a goal, some are relaxed.</li>
          <li><b>Earn points</b> and spend them at the Restoration Station. Prices rise when the planet's stock runs low.</li>
          <li><b>Restore.</b> Give materials to tasks here or one route away. Restored facilities start supplying the whole planet.</li>
          <li><b>Read the world.</b> Seasons change routes and terrain. Pollution travels downstream and on currents, building pressure until something breaks — that's where incidents come from.</li>
          <li><b>Build the Forever Home</b> once every zone has bloomed at least once.</li>
        </ol>
        <p className="muted">Hearts: failing a timed challenge costs one; a flawless run earns one. Downed Ibas can be revived by a friend's heart within 15 seconds.</p>
        <p className="muted">The other Ibas in this prototype are simulated players, marked 🤖.</p>
        <button className="btn btn--gold" onClick={() => dispatch({ type: 'nav', screen: 'menu' })}>Back</button>
      </Panel>
    </div>
  );
}

export function Settings() {
  const { state, dispatch } = useGame();
  const set = (patch: Partial<typeof state.settings>) => dispatch({ type: 'settings', patch });
  return (
    <div className="screen center">
      <Space />
      <Panel className="prose sheet">
        <h2>Settings</h2>
        <label className="toggle">
          <input type="checkbox" checked={state.settings.sound} onChange={(e) => set({ sound: e.target.checked })} />
          Sound effects
        </label>
        <label className="toggle">
          <input type="checkbox" checked={state.settings.reducedMotion} onChange={(e) => set({ reducedMotion: e.target.checked })} />
          Reduce motion
        </label>
        <button className="btn btn--gold" onClick={() => dispatch({ type: 'nav', screen: state.startedAt ? 'map' : 'menu' })}>Back</button>
      </Panel>
    </div>
  );
}

export function CharacterSelect() {
  const { state, dispatch } = useGame();
  const chosen = IBAS.find((i) => i.id === state.me) ?? null;
  return (
    <div className="screen select">
      <Space />
      <h2 className="screen-title">Choose your Iba</h2>
      <p className="screen-sub">Same abilities, different souls. Pick the one that feels like you.</p>
      <div className="select__stage">
        <div className="select__hero">
          {chosen ? (
            <>
              <Iba id={chosen.id} size={230} mood="celebrate" />
              <h3>{chosen.name}</h3>
              <p>{chosen.personality}</p>
            </>
          ) : (
            <p className="muted">Tap an Iba to meet them.</p>
          )}
        </div>
        <div className="select-grid">
          {IBAS.map((i) => (
            <button key={i.id} className={`select-card ${state.me === i.id ? 'is-chosen' : ''}`} onClick={() => dispatch({ type: 'pick', iba: i.id })}>
              <Iba id={i.id} size={104} mood={state.me === i.id ? 'happy' : 'idle'} />
              <strong>{i.name}</strong>
            </button>
          ))}
        </div>
      </div>
      <div className="row">
        <button className="btn btn--ghost" onClick={() => dispatch({ type: 'nav', screen: 'menu' })}>Back</button>
        <button className="btn btn--gold btn--lg" disabled={!state.me} onClick={() => dispatch({ type: 'nav', screen: 'lobby' })}>To the lobby</button>
      </div>
    </div>
  );
}
