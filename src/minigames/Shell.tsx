import { useEffect, useRef, useState, type ComponentType } from 'react';
import { mePlayer, sosHelper, useGame } from '../game/store';
import { ACTIVITIES } from '../data/content';
import { COOP_FULL_SHARE } from '../data/balance';
import { capName } from '../game/helpers';
import type { IbaId } from '../game/types';
import { Iba } from '../components/Iba';
import { Frame, Hud, Panel } from '../components/ui';
import { TIMING_LABEL } from '../screens/ZoneView';
import { TreasureChest } from './TreasureChest';
import { FishOrPlastic } from './FishOrPlastic';
import { WasteSorting } from './WasteSorting';
import { RepairPump } from './RepairPump';
import { PlantForest } from './PlantForest';
import { ChemicalMatching } from './ChemicalMatching';
import { ChemicalTubes } from './ChemicalTubes';
import { GrowGarden } from './GrowGarden';
import { SaveSoil } from './SaveSoil';
import { SolarLight } from './SolarLight';
import { SavePond } from './SavePond';
import { WaterSaving, WhaleCleaning } from './americas';
import { GarbageMonster, LandfillEscape } from './asia';
import { WaterCarrier } from './africa';
import { BuildNest } from './oceania';
import { IceStacking, MeltingPlatforms, SaveChicks } from './antarctica';

/**
 * Every mini-game reports once through onFinish. `bonus` ≥ 10 marks a flawless run.
 * Co-op games receive their partners and report your share of the shared objective (0..1).
 */
export interface GameProps {
  partners: string[];
  /** The player's own Iba, so games can show you in the action. */
  me: IbaId;
  onFinish: (success: boolean, bonus?: number, share?: number) => void;
  /** Leave the game, exactly like the Leave / Give up button above it (for games with their own Home button). */
  onLeave?: () => void;
}

/** The briefing shown before each game: a short story and what earns the bonus. */
const BRIEF: Record<string, { synopsis: string; bonus?: string }> = {
  'fish-or-plastic': { synopsis: 'The reef is choking on plastic that looks just like the fish swimming through it. Pick out the rubbish before it sinks into the coral.', bonus: '+10 for a run with no mistakes' },
  'water-saving': { synopsis: 'The delta is drying out and every drop counts. Bring five plots back to life without wasting the little water there is.', bonus: '+10 if you use 6 pours or fewer, +5 for 7' },
  'whale-cleaning': { synopsis: 'A whale has swallowed a mouthful of rubbish. Help it out, gently — every kind of junk needs its own touch.' },
  'waste-sorting': { synopsis: 'The landfill is overflowing. Toss what can still be recycled into the right bins before the next truck arrives.', bonus: '+10 for a run with no mistakes' },
  'landfill-escape': { synopsis: 'You are stuck at the foot of a mountain of rubbish, and it keeps raining down. Dodge it until the way out clears.', bonus: '+10, minus 3 for every hit you take' },
  'garbage-monster': { synopsis: 'A monster made of rubbish is chasing you through the city. Stay ahead of it until help arrives.', bonus: '+10 if you finish without losing a life' },
  'repair-pump': { synopsis: 'The village pump has fallen apart in the heat. Rebuild it piece by piece so the water can flow again.', bonus: '+5 if you finish with 2 misses or fewer' },
  'water-carrier': { synopsis: 'The well is far from home and the path is rough. Carry the water back without spilling it on the way.', bonus: '+10 if you deliver 80% of the water, +5 for 50%' },
  'plant-forest': { synopsis: 'The ridge was logged bare. Match the seedlings in pairs to plant it back, until it is a forest again.', bonus: '+10, minus 2 for every wrong pair' },
  'build-nest': { synopsis: 'A bird is building a nest high in the canopy, but people have left junk everywhere. Help it pick only natural materials.', bonus: '+10, minus 3 for every piece of junk you catch' },
  'save-chicks': { synopsis: 'The ice under the penguin colony is melting. Keep the curious chicks close to mum until the danger passes.', bonus: '+10 if no chick falls in' },
  'melting-platforms': { synopsis: 'The ice shelf is breaking up. Cross the melting floes to the far shore and reach the ❄ token before it is too late.', bonus: '+10, minus 4 for every fall' },
  'ice-stacking': { synopsis: 'The research station needs a wall against the wind. Stack the ice blocks into a tower that holds.', bonus: '+3 for every perfect drop, up to +10' },
  'chemical-matching': { synopsis: 'Old drums of chemicals are leaking into the ruins. Seal each one in the container that keeps it safe.', bonus: '+10, minus 3 for every mistake' },
  'save-soil': { synopsis: 'Drought and wind are stripping the village farmland down to dust. Soil is alive — protect it with mulch, water, roots and terraces so it can hold water and grow food again.', bonus: '+10 if no tile turns to desert' },
  'grow-garden': { synopsis: 'The storm flattened the community garden. Plant seeds and help them grow, two by two, until a tomato plant is heavy with fruit again.', bonus: '+10 if you never undo or restart' },
  'solar-light': { synopsis: 'The hill village is in the dark. Catch the sunlight with a chain of solar panels and bounce it all the way to the house that matches its colour.', bonus: '+10 if you light it within 45 seconds, +5 within 70' },
  'save-pond': { synopsis: 'A crane is dangling a huge net of garbage over the village pond. Guess the hidden word before the load drops in and pollutes the water.', bonus: '+10 if you save it within 40 seconds, +5 within 60' },
  'chemical-tubes': { synopsis: 'The chemical works spilled three chemicals into the same tubes. Separate them so each can be neutralised safely, before the leak spreads.', bonus: '+10 if you never undo or restart, +5 for 3 times or fewer' },
};

const GAMES: Record<string, { component: ComponentType<GameProps>; howTo: string[] }> = {
  'fish-or-plastic': {
    component: FishOrPlastic,
    howTo: ['Bottles and look-alike fish dart through the water — faster as time runs down.', 'Tap 12 plastic bottles 🧴 before time runs out.', 'Tapping a fish counts as a mistake. No mistakes = bonus.'],
  },
  'waste-sorting': {
    component: WasteSorting,
    howTo: ['Grab the rubbish and pull it back like a slingshot — the further you pull, the harder it flies. Let go to throw.', 'The dotted line shows exactly where it will go; it turns gold when it will land in a bin. Keys 1–4 throw straight to a bin.', 'Paper, plastic, metal and glass each have their own bin. Missed throws come back to you. Sort 12 before time runs out; five wrong bins and you lose.'],
  },
  'repair-pump': {
    component: RepairPump,
    howTo: ['A spark slides along the pump gauge.', 'Tap anywhere (or press Space) the moment it touches the green zone — each good tap rebuilds part of the pump.', 'Six stages to a working pump. Six misses and the repair fails.'],
  },
  'plant-forest': {
    component: PlantForest,
    howTo: ['Every card has a twin somewhere on the board. Flip any two to look at them.', 'A matching pair stays face up. If they don\'t match, they flip back over — remember where they were!', 'Match all eight pairs to win. Six wrong pairs in a row and you lose.'],
  },
  'whale-cleaning': { component: WhaleCleaning, howTo: ['Plastic bags: swipe them away. Bottles: tap to pop them out.', 'Tangled nets: drag and pull until they come free. Slime: scrub back and forth.', 'Clear the whole mouth — there\'s no rush.'] },
  'water-saving': { component: WaterSaving, howTo: ['Pick a plot, then hold the button to pour.', 'Stop between the two dashed lines and a plant grows. Go over the top line and it drowns.', 'You only have 8 pours for all five plots — fewer pours earn a bonus.'] },
  'landfill-escape': { component: LandfillEscape, howTo: ['Rubbish keeps tumbling down the landfill. Run left and right with ← → or hold where you want to go.', 'A shadow shows where each piece will land, so keep moving and stay out from under it.', 'Survive 40 seconds. Take more than 3 hits and you lose.'] },
  'garbage-monster': { component: GarbageMonster, howTo: ['A monster made of rubbish is chasing you!', 'Jump over the rubbish and rocks with Space, ↑ or a tap.', 'Survive 30 seconds. Every hit lets it closer — three hits and it catches you.'] },
  'water-carrier': { component: WaterCarrier, howTo: ['Carry the water pot home across uneven ground.', 'Lean against the wobble with ← → (or hold the lean buttons).', 'Tilt too far and water spills. Deliver at least 30%.'] },
  'build-nest': { component: BuildNest, howTo: ['Twigs, leaves, moss, feathers and straw fall from the canopy. Move the nest with your pointer or ← →.', 'Catch natural materials — light ones drift and sway, heavy ones drop fast. Anything that touches the nest goes in: +2 points each.', 'Rubbish bounces off and takes away 2 points. Missing a piece costs nothing. Reach 24 points to finish.'] },
  'save-chicks': { component: SaveChicks, howTo: ['The ice under the colony is melting.', 'Tap chicks that wander toward the edge to bring them back to the middle.', 'Lose two and the colony is in danger. Hold out for 30 seconds.'] },
  'melting-platforms': { component: MeltingPlatforms, howTo: ['Cross the floes to the far shore, then walk along the shore to the ❄ token to win.', 'Each floe melts soon after you step on it; thin cracked ones melt faster. The shores never melt.', 'Fall in and you start again on new floes. Three falls and you lose.'] },
  'ice-stacking': { component: IceStacking, howTo: ['An ice block slides back and forth above the stack.', 'Tap (or Space) to drop it. Overhangs break off.', 'Stack ten blocks.'] },
  'chemical-tubes': {
    component: ChemicalTubes,
    howTo: ['Tap a tube to lift it, then tap another tube to pour into it (or press 1–4).', 'You can only pour onto the same colour or into an empty tube, and only while there is room. Every matching layer on top pours at once.', 'Sort three levels — each more mixed — so every tube holds one colour, before time runs out. Undo and Restart are there if you get stuck.'],
  },
  'save-pond': {
    component: SavePond,
    howTo: ['Guess the hidden word one letter at a time — tap a key or type it. The hint under the word helps.', 'A right letter fills in everywhere it appears. A wrong letter lowers the crane one step.', 'Four wrong letters and the garbage drops into the pond. Finish the word before that, and before time runs out, to save it.'],
  },
  'solar-light': {
    component: SolarLight,
    howTo: ['A beam of coloured light shines from the lamp. Each solar panel reflects it from its bright front edge — light hitting a panel from behind is blocked.', 'Drag a panel to turn it, or tap its ⟳ handle to turn it 5° (hold to keep turning). Keys: 1–5 pick a panel, ← → turn it, Shift for bigger steps.', 'Bounce the light off every panel and into the house of the same colour before time runs out — skip a panel and it doesn\'t count.'],
  },
  'save-soil': {
    component: SaveSoil,
    howTo: ['Pick a tool from the toolbar (or keys 1–5), then tap a tile to use it. Each tool is limited, so choose where it helps most.', 'Mulch keeps moisture in, drip irrigation waters (using stored water), tanks catch rain, plants hold soil against wind, and terraces stop bare slopes washing away in rain.', 'Restore and protect 70% of the farmland before time runs out. Watch for wind and rain warnings — and if 5 tiles turn to desert, the farm is lost.'],
  },
  'grow-garden': {
    component: GrowGarden,
    howTo: ['Swipe (or use the arrow keys / WASD) to slide every plant on the board that way.', 'Two of the same plant that bump together grow into the next stage: seed → sprout → young plant → bud → flower → tomato plant.', 'Grow a tomato plant before time runs out. If the board fills up with no matches left, the garden wilts. You have 3 undos.'],
  },
  'chemical-matching': {
    component: ChemicalMatching,
    howTo: ['Pick a chemical on the left, then the container that keeps it safe on the right.', 'Each correct match clears the polluted ruins a little more.', 'Four mistakes and the spill spreads — you lose.'],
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
  // Exactly one result per run. Games often finish on a short timer (a win fade), so a result may
  // arrive after the player has pressed Leave: it still counts, and only a run that never reports is a loss.
  const run = useRef({ round: 0, reported: false });
  /** How long a game may take to report after you leave before it counts as given up. */
  const LATE_RESULT_MS = 3500;

  // The keyboard belongs to the game while it's running: a text box left focused (the chat, a barter
  // dropdown) would otherwise swallow the arrow keys, since typing never steers a game.
  const releaseTyping = () => {
    const el = document.activeElement as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) el.blur();
  };
  useEffect(() => { if (phase === 'play') releaseTyping(); }, [phase, round]);

  const finish = (success: boolean, bonus = 0, share?: number) => {
    const r = run.current;
    if (r.round !== round || r.reported) return;
    r.reported = true;
    setResult({ success, bonus, share });
    setPhase('done');
    const mine = partners.length ? share ?? 1 / (partners.length + 1) : undefined;
    dispatch({
      type: 'activityResult', player: me.id, activity: act.id, success, bonus,
      ...(partners.length && { share: mine, partners: partners.map((id) => ({ id, share: (1 - mine!) / partners.length })) }),
    });
  };

  const leave = () => {
    // Giving up mid-run costs a heart — unless the game was already won and just finishing its animation.
    const r = run.current;
    if (phase === 'play' && act.heartOnFail && !r.reported) {
      setTimeout(() => {
        if (r.reported) return;
        r.reported = true;
        dispatch({ type: 'activityResult', player: me.id, activity: act.id, success: false });
      }, LATE_RESULT_MS);
    }
    dispatch({ type: 'closeActivity' });
  };

  const Game = game.component;
  return (
    <Frame>
      <Hud />
      <main className="activity-view">
        <div className="activity-view__head">
          <h2>{act.name}</h2>
          <span className="tag">{TIMING_LABEL[act.timing]}</span>
          <span className="tag">{partners.length ? `👥 ${sosHelper(state) && partners.includes(sosHelper(state)!) ? 'With' : 'Co-op with'} ${partners.map(capName).join(', ')}` : '👤 Solo'}</span>
          <button
            className="btn btn--sm btn--ghost"
            onClick={leave}
          >
            {phase === 'play' && act.heartOnFail ? 'Give up (−💚)' : 'Leave'}
          </button>
        </div>

        {phase === 'intro' && (
          <section className="briefing">
            <div className="briefing__hero">
              <div className="briefing__ibas">
                <Iba id={me.iba} mood="happy" size={110} />
                {partners.map((id) => <Iba key={id} id={id as IbaId} mood="happy" size={86} />)}
              </div>
              <p className="briefing__synopsis">{BRIEF[act.id]?.synopsis ?? act.blurb}</p>
            </div>
            <div className="briefing__grid">
              <article className="briefing__card">
                <h3>How to play</h3>
                {game.howTo.map((h) => <p key={h}>{h}</p>)}
              </article>
              <article className="briefing__card">
                <h3>Rewards</h3>
                <p className="briefing__reward"><span><i className="coin" /></span><span><b>+{act.reward} points</b> for finishing</span></p>
                {BRIEF[act.id]?.bonus && <p className="briefing__reward"><span aria-hidden>✨</span><span><b>Bonus:</b> {BRIEF[act.id]!.bonus}</span></p>}
                {act.timing === 'timed' && <p className="briefing__reward"><span aria-hidden>💚</span><span><b>+1 heart</b> for a flawless run</span></p>}
                {partners.length > 0 && (
                  <p className="briefing__reward"><span aria-hidden>👥</span><span>Co-op with {partners.map(capName).join(' and ')}: do at least {Math.round(COOP_FULL_SHARE * 100)}% of the work for the full reward, less earns half</span></p>
                )}
                {act.heartOnFail && <p className="briefing__reward is-risk"><span aria-hidden>💔</span><span>Losing or giving up costs <b>1 heart</b></span></p>}
              </article>
            </div>
            <button className="btn btn--gold btn--xl briefing__start" onClick={() => setPhase('play')}>▶ Start minigame</button>
          </section>
        )}

        {phase === 'play' && (
          <div className="stage" onPointerDownCapture={releaseTyping}>
            <Game key={round} onFinish={finish} onLeave={leave} partners={partners} me={me.iba} />
            <TreasureChest key={`chest${round}`} running={phase === 'play'} onOpen={(m) => dispatch({ type: 'openChest', player: me.id, material: m })} />
          </div>
        )}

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
              <button className="btn btn--ghost" disabled={!!me.downedAt} onClick={() => {
                // Re-open the game so an Iba who answered your SOS since the last round joins this one.
                dispatch({ type: 'openActivity', id: act.id });
                run.current = { round: round + 1, reported: false }; setRound((r) => r + 1); setResult(null); setPhase('play');
              }}>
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
