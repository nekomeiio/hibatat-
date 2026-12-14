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
import { FishFood, TurtleRescue, WaterGates, WaterSaving, WhaleCleaning } from './americas';
import { CatchRubbish, GarbageMonster, LandfillEscape } from './asia';
import { BeatHeat, LastWater, WaterCarrier } from './africa';
import { BuildNest, HiddenWildlife } from './oceania';
import { EggBalance, HabitatMatch, IceStacking, MeltingPlatforms, SaveChicks } from './antarctica';
import { FactoryShutdown, FindContaminant, ToxicCountdown } from './europe';

/**
 * Every mini-game reports once through onFinish. `bonus` ≥ 10 marks a flawless run.
 * Co-op games receive their partners and report your share of the shared objective (0..1).
 */
export interface GameProps {
  partners: string[];
  /** The player's own Iba, so games can show you in the action. */
  me: IbaId;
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
  'turtle-rescue': { component: TurtleRescue, howTo: ['Guide each turtle through the nets to the open sea (arrows or tap a neighbouring square).', 'Plastic bags look like jellyfish — a turtle that bites one has to start over.', 'Free three turtles.'] },
  'water-gates': { component: WaterGates, howTo: ['Tap a gate to switch which way its water flows.', 'Send every clean source to the reservoir and the dirty water to the treatment pond.', 'Nothing dirty should reach the reservoir or the sea.'] },
  'whale-cleaning': { component: WhaleCleaning, howTo: ['Press and drag across the plastic and slime caught in the whale\'s baleen.', 'Slime takes a few more scrubs.', 'Take your time — the whale is patient.'] },
  'water-saving': { component: WaterSaving, howTo: ['Pick a seedling, then hold the button to pour.', 'Stop when the water sits in its green band.', 'Every pour counts as a prompt: fewer pours and no waste earn a bonus.'] },
  'fish-food': { component: FishFood, howTo: ['Natural food (little shrimp) and plastic pellets drift down.', 'Tap food to feed the fish, tap plastic to scoop it out.', 'Plastic that reaches the fish gets swallowed. Feed ten meals.'] },
  'landfill-escape': { component: LandfillEscape, howTo: ['Climb out of the landfill while rubbish tumbles down.', 'Move between lanes with ← → (or tap left/right). Watch the shadows.', 'Getting hit stuns you and slides you back a little.'] },
  'garbage-monster': { component: GarbageMonster, howTo: ['A monster made of rubbish is chasing you through the city!', 'Jump the rubble with Space or a tap.', 'Survive 30 seconds. Three hits and it catches you.'] },
  'catch-rubbish': { component: CatchRubbish, howTo: ['Rubbish is floating down the river.', 'Move the bin with your pointer or ← →.', 'Misses are fine — keep going until the river is clear.'] },
  'water-carrier': { component: WaterCarrier, howTo: ['Carry the water pot home across uneven ground.', 'Lean against the wobble with ← → (or hold the lean buttons).', 'Tilt too far and water spills. Deliver at least 30%.'] },
  'beat-heat': { component: BeatHeat, howTo: ['Heat rays sweep the dunes. Red columns are about to be hit.', 'Move with ← → or tap a column. Shade under rocks and trees is always safe.', 'Three burns and you overheat. Last 30 seconds.'] },
  'last-water': { component: LastWater, howTo: ['Trek to the spring across the sand (arrows or tap).', 'Every step costs a sip; sand pits cost two more.', 'Every four steps a sandstorm moves the pits. Don\'t run dry!'] },
  'build-nest': { component: BuildNest, howTo: ['Materials fall from the canopy.', 'Catch twigs, moss, feathers and grass with the nest. Dodge straws, wire and caps.', 'Collect twelve good pieces.'] },
  'hidden-wildlife': { component: HiddenWildlife, howTo: ['Animals are hiding behind bushes, rocks and logs.', 'Watch for rustling to spot where they are.', 'Find them all — no rush.'] },
  'habitat-match': { component: HabitatMatch, howTo: ['Choose an animal, then tap the place where it lives.', 'A wrong guess gives you a hint about the animal.', 'Place all six.'] },
  'save-chicks': { component: SaveChicks, howTo: ['The ice under the colony is melting.', 'Tap chicks that wander toward the edge to bring them back to the middle.', 'Lose two and the colony is in danger. Hold out for 30 seconds.'] },
  'melting-platforms': { component: MeltingPlatforms, howTo: ['Cross the floes from the left shore to the right.', 'Each floe melts soon after you step on it; thin cracked ones melt faster.', 'Fall in and you start again with new floes.'] },
  'egg-balance': { component: EggBalance, howTo: ['Hold to waddle (or Space); let go to slow down.', 'Slick blue ice makes you slide; rushing makes the egg wobble.', 'Wait for the cracks to close before crossing them.'] },
  'ice-stacking': { component: IceStacking, howTo: ['An ice block slides back and forth above the stack.', 'Tap (or Space) to drop it. Overhangs break off.', 'Stack ten blocks.'] },
  'factory-shutdown': { component: FactoryShutdown, howTo: ['Every alarm must go dark to shut the plant down safely.', 'Each switch flips its own alarm and the ones next to it.', 'Two panels to clear.'] },
  'find-contaminant': { component: FindContaminant, howTo: ['One drum is leaking into the river.', 'Read the clues and inspect the drums.', 'Name the leaking one — wrong guesses reveal another clue.'] },
  'toxic-countdown': { component: ToxicCountdown, howTo: ['Gas is filling the works! Three quick fixes before it does.', 'Vent valves in order, reconnect the coolant lines, then mix the neutraliser.', 'You have 45 seconds.'] },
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

        {phase === 'play' && <div className="stage"><Game key={round} onFinish={finish} partners={partners} me={me.iba} /></div>}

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
