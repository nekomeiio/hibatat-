import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from './Shell';
import { pickOne, useOnce, usePartners } from './kit';
import { Timer, useCountdown } from './useCountdown';

// ---------------------------------------------------------------- Factory Shutdown (goal, co-op)

/** Alarm panel: each switch toggles its light and its neighbours. Turn every alarm off to shut the plant down safely. */
function makePanel(n: number) {
  const needed = new Set<number>();
  while (needed.size < Math.ceil(n * n * 0.4)) needed.add(Math.floor(Math.random() * n * n));
  return needed;
}

export function FactoryShutdown({ onFinish, partners }: GameProps) {
  const SIZES = [3, 4];
  const [round, setRound] = useState(0);
  const n = SIZES[round];
  const [needed, setNeeded] = useState(() => makePanel(SIZES[0]));
  const [by, setBy] = useState<Record<string, number>>({});
  const { finish, done } = useOnce(onFinish);
  // A light is on when an odd number of its "needed" presses cover it.
  const lit = (i: number) => {
    const r = Math.floor(i / n), c = i % n;
    return [i, r > 0 ? i - n : -1, r < n - 1 ? i + n : -1, c > 0 ? i - 1 : -1, c < n - 1 ? i + 1 : -1].filter((j) => j >= 0 && needed.has(j)).length % 2 === 1;
  };
  const press = (i: number, who: string) => {
    if (done.current) return;
    setNeeded((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i); else next.add(i);
      return next;
    });
    setBy((b) => ({ ...b, [who]: (b[who] ?? 0) + 1 }));
  };
  // When the last alarm goes dark: next panel, or the plant is safe. (Larger panels have several
  // valid switch patterns, so check the lights themselves, not the pattern that generated them.)
  const allDark = Array.from({ length: n * n }, (_, i) => i).every((i) => !lit(i));
  useEffect(() => {
    if (!allDark || done.current) return;
    if (round === SIZES.length - 1) {
      const total = Object.values(by).reduce((a, b) => a + b, 0) || 1;
      finish(true, 5, partners.length ? (by.me ?? 0) / total : undefined);
    } else {
      const t = setTimeout(() => { setRound(round + 1); setNeeded(makePanel(SIZES[round + 1])); }, 600);
      return () => clearTimeout(t);
    }
  }, [needed, round]); // eslint-disable-line react-hooks/exhaustive-deps
  usePartners(partners, 5500, (who) => { if (needed.size) press(pickOne([...needed]), who); });

  return (
    <div className="mg mg--factory">
      <div className="mg__stats"><span>🏭 panel {round + 1}/{SIZES.length}</span><span className="small">Each switch flips its alarm and the ones beside it. Turn every alarm off.</span></div>
      <div className="panel-grid" style={{ gridTemplateColumns: `repeat(${n}, 64px)` }}>
        {Array.from({ length: n * n }, (_, i) => (
          <button key={`${round}-${i}`} className={`alarm ${lit(i) ? 'is-on' : ''}`} onClick={() => press(i, 'me')} aria-label={lit(i) ? 'alarm on' : 'alarm off'}>
            <span className="alarm__lamp" />
            <span className="alarm__switch" />
          </button>
        ))}
      </div>
      {partners.length > 0 && <p className="small muted">Your partners are working the switches too.</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Find the Contaminant (relaxed)

const COLORS = [{ id: 'orange', c: '#e8873a' }, { id: 'green', c: '#7aa83a' }, { id: 'grey', c: '#8a8f98' }];
const LABELS = [{ id: 'skull', icon: '☠️' }, { id: 'flame', icon: '🔥' }, { id: 'drop', icon: '💧' }];
const STATES = ['dented', 'rusty', 'sealed'];
type Drum = { id: number; color: (typeof COLORS)[number]; label: (typeof LABELS)[number]; state: string };

export function FindContaminant({ onFinish }: GameProps) {
  const { drums, culprit } = useMemo(() => {
    const all: Drum[] = [];
    for (const color of COLORS) for (const label of LABELS) for (const state of STATES) all.push({ id: 0, color, label, state });
    const pick = all.sort(() => Math.random() - 0.5).slice(0, 9).map((d, i) => ({ ...d, id: i }));
    return { drums: pick, culprit: pick[Math.floor(Math.random() * pick.length)] };
  }, []);
  const clues = [
    `Streaks of ${culprit.color.id} residue run down the bank below it.`,
    `Fish keep away from the water by a drum with a ${culprit.label.id} label.`,
    `The leak comes through a ${culprit.state === 'sealed' ? 'loose cap on a sealed' : culprit.state} drum.`,
  ];
  const [shown, setShown] = useState(1);
  const [sel, setSel] = useState<number | null>(null);
  const [out, setOut] = useState<number[]>([]);
  const [msg, setMsg] = useState('Read the clues, inspect the drums, then name the leaking one.');
  const { finish } = useOnce(onFinish);
  const accuse = () => {
    if (sel === null) return;
    if (sel === culprit.id) { setMsg('Found it! The leak is plugged.'); setTimeout(() => finish(true, Math.max(0, 10 - (shown - 1) * 3 - out.length * 2)), 600); }
    else { setOut([...out, sel]); setMsg('Not this one — it\'s clean. Another clue surfaces.'); setShown((s) => Math.min(clues.length, s + 1)); setSel(null); }
  };
  const d = sel !== null ? drums[sel] : null;
  return (
    <div className="mg mg--factory">
      <div className="mg__stats"><span>🔍 clues {shown}/{clues.length}</span><span className="small">{msg}</span></div>
      <ul className="clues">{clues.slice(0, shown).map((c) => <li key={c}>{c}</li>)}</ul>
      <div className="drums">
        {drums.map((dr) => (
          <button key={dr.id} className={`drum drum--${dr.state} ${sel === dr.id ? 'is-sel' : ''} ${out.includes(dr.id) ? 'is-out' : ''}`} disabled={out.includes(dr.id)} onClick={() => setSel(dr.id)} style={{ ['--drum' as string]: dr.color.c }}>
            <span className="drum__body"><span className="drum__label">{dr.label.icon}</span></span>
          </button>
        ))}
      </div>
      <div className="row">
        {d && <span className="small">This drum: {d.color.id}, {d.label.id} label, {d.state}.</span>}
        <button className="btn btn--gold btn--sm" disabled={sel === null} onClick={accuse}>It's this one</button>
        <button className="btn btn--ghost btn--sm" disabled={shown >= clues.length} onClick={() => setShown((s) => s + 1)}>Another clue</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Toxic Countdown (timed)

const TOXIC_TIME = 45;

export function ToxicCountdown({ onFinish }: GameProps) {
  const [stage, setStage] = useState(0);
  const { finish, done } = useOnce(onFinish);
  const [mistakes, setMistakes] = useState(0);
  const left = useCountdown(TOXIC_TIME, () => finish(false));
  const next = () => { if (stage === 2) finish(true, mistakes === 0 ? 10 : 0); else setStage(stage + 1); };
  const wrong = () => setMistakes((m) => m + 1);

  // 1: vent the valves from lowest pressure to highest.
  const valves = useMemo(() => [...Array(5)].map(() => 10 + Math.floor(Math.random() * 90)), []);
  const [vented, setVented] = useState<number[]>([]);
  const order = useMemo(() => valves.map((v, j) => [v, j]).sort((a, b) => a[0] - b[0]).map(([, j]) => j), [valves]);
  const ventedRef = useRef<number[]>([]);
  const vent = (i: number) => {
    const prev = ventedRef.current;
    ventedRef.current = order[prev.length] === i ? [...prev, i] : [];
    if (!ventedRef.current.length) wrong();
    setVented(ventedRef.current);
  };
  useEffect(() => { if (stage === 0 && vented.length === valves.length) next(); }, [vented]); // eslint-disable-line react-hooks/exhaustive-deps
  // 2: reconnect the coolant lines by colour.
  const WIRES = ['#e0573f', '#3f86d9', '#f2c14e', '#7aa83a'];
  const ports = useMemo(() => [...WIRES].sort(() => Math.random() - 0.5), []);
  const [wire, setWire] = useState<string | null>(null);
  const [joined, setJoined] = useState<string[]>([]);
  const plug = (c: string) => {
    if (!wire) return;
    if (c === wire) { const n = [...joined, c]; setJoined(n); setWire(null); if (n.length === WIRES.length) next(); } else { wrong(); setWire(null); }
  };
  // 3: mix two neutraliser flasks that sum to the target.
  const flasks = useMemo(() => [...Array(6)].map(() => 2 + Math.floor(Math.random() * 15)), []);
  const target = useMemo(() => flasks[1] + flasks[4], [flasks]);
  const [mix, setMix] = useState<number[]>([]);
  const pour = (i: number) => setMix((prev) => (prev.length >= 2 ? [i] : [...prev, i]));
  useEffect(() => {
    if (stage !== 2 || mix.length < 2) return;
    if (mix[0] !== mix[1] && flasks[mix[0]] + flasks[mix[1]] === target) next();
    else { wrong(); setMix([]); }
  }, [mix]); // eslint-disable-line react-hooks/exhaustive-deps

  const gas = 1 - left / TOXIC_TIME;
  return (
    <div className="mg mg--factory toxic" style={{ ['--gas' as string]: gas }}>
      <Timer left={left} total={TOXIC_TIME} />
      <div className="mg__stats"><span>☣️ step {stage + 1}/3</span><span className="small">{['Vent the valves from lowest pressure to highest.', 'Reconnect each coolant line to its matching port.', `Mix two flasks that add up to exactly ${target}.`][stage]}</span><span>slips {mistakes}</span></div>
      {stage === 0 && (
        <div className="toxic__row">
          {valves.map((v, i) => <button key={i} className={`valve ${vented.includes(i) ? 'is-done' : ''}`} disabled={vented.includes(i) || done.current} onClick={() => vent(i)}><b>{v}</b><small>psi</small></button>)}
        </div>
      )}
      {stage === 1 && (
        <div className="toxic__wires">
          <div>{WIRES.map((c) => <button key={c} className={`wire ${wire === c ? 'is-sel' : ''}`} disabled={joined.includes(c)} style={{ background: c }} onClick={() => setWire(c)} aria-label="wire" />)}</div>
          <div>{ports.map((c) => <button key={c} className={`port ${joined.includes(c) ? 'is-done' : ''}`} style={{ borderColor: c }} onClick={() => plug(c)} aria-label="port" />)}</div>
        </div>
      )}
      {stage === 2 && (
        <div className="toxic__row">
          {flasks.map((f, i) => <button key={i} className={`flask ${mix.includes(i) ? 'is-sel' : ''}`} onClick={() => pour(i)}><span>🧪</span><b>{f}</b></button>)}
        </div>
      )}
      <div className="toxic__gas" />
    </div>
  );
}
