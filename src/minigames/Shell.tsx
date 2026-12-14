import { useState, type ComponentType } from 'react';
import { mePlayer, useGame } from '../game/store';
import { ACTIVITIES } from '../data/content';
import { COOP_FULL_SHARE } from '../data/balance';
import { capName } from '../game/helpers';
import type { IbaId } from '../game/types';
import { Iba } from '../components/Iba';
import { Frame, Hud, Panel } from '../components/ui';
import { TIMING_LABEL } from '../screens/ZoneView';
import { FishOrPlastic } from './FishOrPlastic';
import { WasteSorting } from './WasteSorting';
import { RepairPump } from './RepairPump';
import { PlantForest } from './PlantForest';
import { IcePath } from './IcePath';
import { ChemicalMatching } from './ChemicalMatching';

/**
 * Every mini-game reports once through onFinish. `bonus` ≥ 10 marks a flawless run.
 * Co-op games receive their partners and report your share of the shared objective (0..1).
 */
export interface GameProps {
  partners: string[];
  onFinish: (success: boolean, bonus?: number, share?: number) => void;
}

const GAMES: Record<string, { component: ComponentType<GameProps>; howTo: string[] }> = {
  'fish-or-plastic': {
    component: FishOrPlastic,
    howTo: ['Fish and plastic lookalikes pop up from the water.', 'Tap 12 real fish 🐟 before time runs out.', 'Tapping plastic counts as a mistake. No mistakes = bonus.'],
  },
  'waste-sorting': {
    component: WasteSorting,
    howTo: ['Sort each item into glass, paper, plastic or metal.', 'Click a bin, or press 1–4.', 'Sort 15 items before time runs out. A perfect run earns a heart.'],
  },
  'repair-pump': {
    component: RepairPump,
    howTo: ['A spark slides along the pump gauge.', 'Tap (or press Space) when it is inside the green band.', 'Land 8 good taps to bring the pump back to life. No timer, no fail.'],
  },
  'plant-forest': {
    component: PlantForest,
    howTo: ['Click a marked soil patch to plant a sapling.', 'Click it again to water it and watch it grow.', 'Take your time — grow all saplings to finish.'],
  },
  'ice-path': {
    component: IcePath,
    howTo: ['Click an ice block, then click an arrow to slide it one step.', 'A block slid into water freezes into a floor tile.', 'Build a path so the penguin can reach the fish.'],
  },
  'chemical-matching': {
    component: ChemicalMatching,
    howTo: ['Each chemical needs the right containment.', 'Select a chemical, then choose its container.', 'Read the hazard clues. Fewer mistakes = bonus points.'],
  },
};

export function ActivityHost() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const act = ACTIVITIES.find((a) => a.id === state.activeActivity)!;
  const game = GAMES[act.id];
  const [phase, setPhase] = useState<'intro' | 'play' | 'done'>('intro');
  const [result, setResult] = useState<{ success: boolean; bonus: number; share?: number } | null>(null);
  const partners = state.coop?.activity === act.id ? state.coop.partners : [];
  const [round, setRound] = useState(0);

  const finish = (success: boolean, bonus = 0, share?: number) => {
    if (phase !== 'play') return;
    setResult({ success, bonus, share });
    setPhase('done');
    const mine = partners.length ? share ?? 1 / (partners.length + 1) : undefined;
    dispatch({
      type: 'activityResult', player: me.id, activity: act.id, success, bonus,
      ...(partners.length && { share: mine, partners: partners.map((id) => ({ id, share: (1 - mine!) / partners.length })) }),
    });
  };

  const Game = game.component;
  return (
    <Frame>
      <Hud />
      <main className="activity-view">
        <div className="activity-view__head">
          <h2>{act.name}</h2>
          <span className="tag">{TIMING_LABEL[act.timing]}</span>
          <span className="tag">{partners.length ? `👥 Co-op with ${partners.map(capName).join(', ')}` : '👤 Solo'}</span>
          <button
            className="btn btn--sm btn--ghost"
            onClick={() => {
              // Leaving a timed game mid-run counts as a loss; leaving goal or relaxed ones is free.
              if (phase === 'play' && act.heartOnFail) finish(false);
              dispatch({ type: 'closeActivity' });
            }}
          >
            {phase === 'play' && act.heartOnFail ? 'Give up (−💚)' : 'Leave'}
          </button>
        </div>

        {phase === 'intro' && (
          <Panel className="center prose">
            <div className="row">
              <Iba id={me.iba} mood="happy" size={90} />
              {partners.map((id) => <Iba key={id} id={id as IbaId} mood="happy" size={70} />)}
            </div>
            {partners.length > 0 && (
              <p className="small">
                Co-op: the shared objective is bigger, and {partners.map(capName).join(' and ')} (simulated) will work on it with you.
                Everyone who does at least {Math.round(COOP_FULL_SHARE * 100)}% of the work earns the full reward; smaller shares earn half.
              </p>
            )}
            <ul>{game.howTo.map((h) => <li key={h}>{h}</li>)}</ul>
            <p className="small muted">Reward ⭐ {act.reward}{act.heartOnFail ? ' · failing costs 1 💚' : ' · no hearts at risk'}</p>
            <button className="btn btn--gold btn--lg" onClick={() => setPhase('play')}>Start</button>
          </Panel>
        )}

        {phase === 'play' && <div className="stage"><Game key={round} onFinish={finish} partners={partners} /></div>}

        {phase === 'done' && result && (
          <Panel className="center prose result">
            <div className="row">
              <Iba id={me.iba} mood={result.success ? 'celebrate' : 'worried'} size={110} />
              {partners.map((id) => <Iba key={id} id={id as IbaId} mood={result.success ? 'celebrate' : 'worried'} size={80} />)}
            </div>
            {partners.length > 0 && result.share !== undefined && (
              <p className="small">Your share of the work: <b>{Math.round(result.share * 100)}%</b></p>
            )}
            <h2>{result.success ? 'Well done!' : 'Not this time…'}</h2>
            <p>
              {result.success
                ? `+${Math.round((act.reward + result.bonus) * (result.share === undefined || result.share >= COOP_FULL_SHARE ? 1 : 0.5))} points${act.timing === 'timed' && result.bonus >= 10 ? ' and +1 💚 for a flawless run' : ''}.`
                : act.heartOnFail ? 'You lost a heart. Try again or take a breather.' : 'No harm done — try again any time.'}
            </p>
            {result.success && (
              <div className="reward-cards">
                <div className="reward-card reward-card--points"><i className="coin" /><b>+{Math.round((act.reward + result.bonus) * (result.share === undefined || result.share >= COOP_FULL_SHARE ? 1 : 0.5))}</b><small>Points</small></div>
                {act.timing === 'timed' && result.bonus >= 10 && <div className="reward-card reward-card--heart"><i className="heart" /><b>+1</b><small>Heart</small></div>}
                {result.bonus > 0 && <div className="reward-card reward-card--bonus">✦<b>+{result.bonus}</b><small>Bonus</small></div>}
              </div>
            )}
            <div className="row">
              <button className="btn btn--ghost" disabled={!!me.downedAt} onClick={() => { setRound((r) => r + 1); setResult(null); setPhase('play'); }}>
                Play again
              </button>
              <button className="btn btn--gold" onClick={() => dispatch({ type: 'closeActivity' })}>Back to zone</button>
            </div>
          </Panel>
        )}
      </main>
    </Frame>
  );
}
