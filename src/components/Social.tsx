import { useEffect, useRef, useState } from 'react';
import { acceptedBy, canReach, mePlayer, useGame } from '../game/store';
import type { GameState, MaterialId } from '../game/types';
import { ACTIVITIES, EMOJI_REACTIONS, MATERIALS, MATERIAL_IDS, PRESET_MESSAGES, ZONES } from '../data/content';
import { COOP_MAX, MATERIAL_PRICE } from '../data/balance';
import { capName } from '../game/helpers';
import { Iba } from './Iba';
import { Hearts } from './ui';

type Tab = 'chat' | 'requests' | 'trade' | 'ibas';

/** Requests from other Ibas that you could answer right now. */
export const incomingRequests = (s: GameState) => {
  const me = mePlayer(s);
  if (!me) return [];
  return s.requests.filter(
    (r) => r.status === 'open' && r.from !== me.id && !r.responses[me.id] && canReach(s, me.zone, r.zone) && acceptedBy(r).length + 1 < COOP_MAX,
  );
};

export const incomingTrades = (s: GameState) => {
  const me = mePlayer(s);
  return me ? s.trades.filter((t) => t.status === 'open' && t.to === me.id) : [];
};

function Chat() {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const [text, setText] = useState('');
  const [bartering, setBartering] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [state.chat.length]);
  const send = (kind: 'text' | 'preset' | 'emoji', t: string) => dispatch({ type: 'chat', from: me.id, kind, text: t });
  return (
    <div className="chat">
      <div className="chat__feed">
        {state.chat.length === 0 && <p className="muted small">No messages yet. Say hi!</p>}
        {state.chat.slice(-40).map((c) => {
          const p = state.players.find((x) => x.id === c.from);
          return c.from === null ? (
            <div key={c.id} className="chat__system">{c.text}</div>
          ) : (
            <div key={c.id} className={`chat__msg ${c.from === me.id ? 'is-mine' : ''} chat__msg--${c.kind}`}>
              <Iba id={p!.iba} size={22} />
              <span>
                <b>{c.from === me.id ? 'You' : `${capName(c.from)} 🤖`}</b>
                <span className={c.kind === 'emoji' ? 'chat__emoji' : ''}>{c.text}</span>
                {c.barter && <BarterFoot id={c.id} />}
              </span>
            </div>
          );
        })}
        {incomingTrades(state).map((t) => <TradeCard key={t.id} id={t.id} />)}
        <div ref={end} />
      </div>
      <div className="chat__emojis">
        {EMOJI_REACTIONS.map((e) => <button key={e} className="emoji-btn" onClick={() => send('emoji', e)}>{e}</button>)}
      </div>
      <div className="chat__presets">
        {PRESET_MESSAGES.map((m) => <button key={m} className="preset" onClick={() => send('preset', m)}>{m}</button>)}
        <button className={`preset preset--barter ${bartering ? 'is-active' : ''}`} onClick={() => setBartering(!bartering)}>🔁 Ask to barter</button>
      </div>
      {bartering ? (
        <BarterForm onDone={() => setBartering(false)} />
      ) : (
        <form className="chat__input" onSubmit={(e) => { e.preventDefault(); send('text', text); setText(''); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message…" maxLength={200} aria-label="Chat message" />
          <button className="btn btn--sm btn--gold" disabled={!text.trim()}>Send</button>
        </form>
      )}
    </div>
  );
}

/** Ask the team for a material the shop isn't showing, offering one of yours or points. */
function BarterForm({ onDone }: { onDone: () => void }) {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const [need, setNeed] = useState<MaterialId>(MATERIAL_IDS.find((m) => !state.shop.offer.includes(m)) ?? 'seeds');
  const mine = MATERIAL_IDS.filter((m) => me.inventory[m] > 0 && m !== need);
  const [give, setGive] = useState<MaterialId | 'points'>('points');
  const g = give !== 'points' && mine.includes(give) ? give : 'points';
  const cost = MATERIAL_PRICE[need];
  const ok = g !== 'points' || me.points >= cost;
  return (
    <form className="barter" onSubmit={(e) => { e.preventDefault(); dispatch({ type: 'barter', from: me.id, need, give: g === 'points' ? null : g }); onDone(); }}>
      <label>I need <MaterialPicker value={need} onChange={setNeed} label="Material you need" /></label>
      <label>I'll give
        <select value={g} onChange={(e) => setGive(e.target.value as MaterialId | 'points')} aria-label="What you offer">
          <option value="points">{cost} points</option>
          {mine.map((m) => <option key={m} value={m}>{MATERIALS[m].icon} {MATERIALS[m].name} (have {me.inventory[m]})</option>)}
        </select>
      </label>
      <button className="btn btn--sm btn--gold" disabled={!ok} title={ok ? '' : 'Not enough points'}>Ask</button>
    </form>
  );
}

/** Under a barter ask: its status, or a Swap button when another Iba needs something you have. */
function BarterFoot({ id }: { id: number }) {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const c = state.chat.find((x) => x.id === id)!;
  const b = c.barter!;
  if (!b.open) return <small className="barter__state">{c.from === me.id ? 'Answered' : 'Closed'}</small>;
  if (c.from === me.id) return <small className="barter__state">Waiting for an offer…</small>;
  const has = me.inventory[b.need] > 0;
  return (
    <button className="btn btn--sm btn--teal barter__swap" disabled={!has} title={has ? '' : `You don't have ${MATERIALS[b.need].name}`} onClick={() => dispatch({ type: 'acceptBarter', msg: id, player: me.id })}>
      {has ? `Swap — give ${MATERIALS[b.need].icon}` : `You have no ${MATERIALS[b.need].icon}`}
    </button>
  );
}

function Requests() {
  const { state } = useGame();
  const incoming = incomingRequests(state);
  return (
    <div className="req">
      <h4>Nearby requests</h4>
      {incoming.length === 0 && <p className="muted small">No open requests near you.</p>}
      {incoming.map((r) => <RequestCard key={r.id} id={r.id} />)}
    </div>
  );
}

export function RequestCard({ id }: { id: number }) {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const r = state.requests.find((x) => x.id === id)!;
  const act = ACTIVITIES.find((a) => a.id === r.activity)!;
  const joined = acceptedBy(r);
  return (
    <div className="req__card">
      <div className="row row--between">
        <strong>{capName(r.from)} 🤖 · {act.name}</strong>
        <span className="tag">{ZONES[r.zone].name}{r.zone !== me.zone ? ' · 1 route away' : ''}</span>
      </div>
      <p className="small">
        {joined.length ? `In progress with ${joined.map(capName).join(', ')} — ${COOP_MAX - 1 - joined.length} slot open.` : 'Wants a partner for a co-op run.'}
      </p>
      <div className="row">
        <button className="btn btn--sm btn--gold" disabled={!!me.downedAt || state.screen === 'activity'} onClick={() => dispatch({ type: 'respondRequest', request: r.id, player: me.id, accept: true })}>
          {joined.length ? 'Join' : 'Accept'}
        </button>
        <button className="btn btn--sm" onClick={() => dispatch({ type: 'respondRequest', request: r.id, player: me.id, accept: false })}>Decline</button>
      </div>
    </div>
  );
}

export function TradeCard({ id }: { id: number }) {
  const { state, dispatch } = useGame();
  const t = state.trades.find((x) => x.id === id)!;
  const me = mePlayer(state)!;
  const can = (!t.want || me.inventory[t.want.material] >= t.want.qty) && me.points >= (t.points ?? 0);
  return (
    <div className="req__card">
      <strong>{capName(t.from)} 🤖 offers a trade</strong>
      <p className="small">
        You get {MATERIALS[t.give.material].icon} {MATERIALS[t.give.material].name} ×{t.give.qty}
        {t.want ? <> · you give {MATERIALS[t.want.material].icon} {MATERIALS[t.want.material].name} ×{t.want.qty}</> : t.points ? <> · you pay {t.points} points</> : ' as a gift'}
      </p>
      <div className="row">
        <button className="btn btn--sm btn--gold" disabled={!can} title={can ? '' : 'You don’t have enough'} onClick={() => dispatch({ type: 'respondTrade', trade: t.id, accept: true })}>Accept</button>
        <button className="btn btn--sm" onClick={() => dispatch({ type: 'respondTrade', trade: t.id, accept: false })}>Decline</button>
      </div>
    </div>
  );
}

function MaterialPicker({ value, onChange, label }: { value: MaterialId; onChange: (m: MaterialId) => void; label: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as MaterialId)} aria-label={label}>
      {MATERIAL_IDS.map((m) => <option key={m} value={m}>{MATERIALS[m].icon} {MATERIALS[m].name}</option>)}
    </select>
  );
}

function Trade({ target, setTarget }: { target: string | null; setTarget: (id: string) => void }) {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  const others = state.players.filter((p) => p.id !== me.id);
  const to = target ?? others[0]?.id;
  const [give, setGive] = useState<MaterialId>(MATERIAL_IDS.find((m) => me.inventory[m] > 0) ?? 'seeds');
  const [giveQty, setGiveQty] = useState(1);
  const [want, setWant] = useState<MaterialId>('filters');
  const [wantQty, setWantQty] = useState(1);
  const [gift, setGift] = useState(false);
  const recent = state.trades.filter((t) => t.from === me.id).slice(-4).reverse();
  return (
    <div className="trade">
      <label>Trade with
        <select value={to} onChange={(e) => setTarget(e.target.value)}>
          {others.map((p) => <option key={p.id} value={p.id}>{capName(p.id)} (simulated) · {ZONES[p.zone].name}</option>)}
        </select>
      </label>
      <div className="trade__row">
        <span>You give</span>
        <input type="number" min={1} max={9} value={giveQty} onChange={(e) => setGiveQty(Math.max(1, +e.target.value))} aria-label="Give quantity" />
        <MaterialPicker value={give} onChange={setGive} label="Material to give" />
        <span className="small muted">(have {me.inventory[give]})</span>
      </div>
      <label className="toggle"><input type="checkbox" checked={gift} onChange={(e) => setGift(e.target.checked)} /> Send as a gift</label>
      {!gift && (
        <div className="trade__row">
          <span>You get</span>
          <input type="number" min={1} max={9} value={wantQty} onChange={(e) => setWantQty(Math.max(1, +e.target.value))} aria-label="Want quantity" />
          <MaterialPicker value={want} onChange={setWant} label="Material wanted" />
        </div>
      )}
      <button
        className="btn btn--sm btn--gold"
        disabled={!to || me.inventory[give] < giveQty}
        onClick={() => dispatch({ type: 'offerTrade', from: me.id, to: to!, give: { material: give, qty: giveQty }, want: gift ? null : { material: want, qty: wantQty } })}
      >
        Send trading request
      </button>
      {incomingTrades(state).map((t) => <TradeCard key={t.id} id={t.id} />)}
      {recent.length > 0 && (
        <ul className="trade__history">
          {recent.map((t) => (
            <li key={t.id} className="small">
              To {capName(t.to)}: {MATERIALS[t.give.material].icon}×{t.give.qty}{t.want ? ` for ${MATERIALS[t.want.material].icon}×${t.want.qty}` : ' (gift)'} —{' '}
              <b>{{ open: 'waiting…', accepted: 'accepted ✓', declined: 'declined', failed: 'fell through' }[t.status]}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Ibas({ onTrade }: { onTrade: (id: string) => void }) {
  const { state, dispatch } = useGame();
  const me = mePlayer(state)!;
  return (
    <ul className="ibas">
      {state.players.map((p) => {
        const dist = p.zone === me.zone ? 'Here' : canReach(state, me.zone, p.zone) ? '1 route away' : 'Far away';
        return (
          <li key={p.id} className="ibas__row">
            <Iba id={p.iba} size={34} mood={p.downedAt ? 'downed' : 'idle'} />
            <span>
              <b>{p.id === me.id ? 'You' : `${capName(p.id)} 🤖`}</b>
              <small>{ZONES[p.zone].name} · {dist}</small>
            </span>
            <Hearts n={p.hearts} />
            {p.id !== me.id && (
              p.downedAt && p.zone === me.zone ? (
                <button className="btn btn--sm" disabled={me.hearts < 1} onClick={() => dispatch({ type: 'giveHeart', from: me.id, to: p.id })}>Give 💚</button>
              ) : (
                <button className="btn btn--sm" onClick={() => onTrade(p.id)}>Trade</button>
              )
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Collapsible multiplayer dock shown during a session. */
export function SocialDock() {
  const { state } = useGame();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('chat');
  const [target, setTarget] = useState<string | null>(null);
  const [seen, setSeen] = useState(0);
  const unread = open && tab === 'chat' ? 0 : state.chat.filter((c) => c.id > seen).length;
  useEffect(() => {
    if (open && tab === 'chat') setSeen(state.chat[state.chat.length - 1]?.id ?? 0);
  }, [open, tab, state.chat]);
  const reqCount = incomingRequests(state).length + state.requests.filter((r) => r.status === 'open' && acceptedBy(r).length && state.players.find((p) => p.id === r.from)?.isBot === false).length;
  const tradeCount = incomingTrades(state).length;
  const tabs: [Tab, string, number][] = [['chat', '💬 Chat', unread], ['requests', '🤝 Requests', reqCount], ['trade', '🔁 Trade', tradeCount], ['ibas', '👽 Ibas', 0]];
  const total = unread + reqCount + tradeCount;

  return (
    <div className={`dock ${open ? 'is-open' : ''}`}>
      {open ? (
        <div className="dock__panel">
          <div className="dock__tabs">
            {tabs.map(([id, label, n]) => (
              <button key={id} className={`dock__tab ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>
                {label}{n > 0 && <span className="badge">{n}</span>}
              </button>
            ))}
            <button className="dock__close" onClick={() => setOpen(false)} aria-label="Close">✕</button>
          </div>
          <div className="dock__body">
            {tab === 'chat' && <Chat />}
            {tab === 'requests' && <Requests />}
            {tab === 'trade' && <Trade target={target} setTarget={setTarget} />}
            {tab === 'ibas' && <Ibas onTrade={(id) => { setTarget(id); setTab('trade'); }} />}
          </div>
          <p className="dock__note">Other Ibas are simulated players on this device.</p>
        </div>
      ) : (
        <button className="dock__fab" onClick={() => setOpen(true)} aria-label={`Team chat${total ? `, ${total} new` : ''}`}>
          <span className="dock__fab-icon" aria-hidden>💬</span>
          <span className="dock__fab-label">Team</span>
          {total > 0 && <span className="badge">{total}</span>}
        </button>
      )}
    </div>
  );
}
