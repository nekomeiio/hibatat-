import { useEffect, useRef } from 'react';
import type { Action } from './store';
import { acceptedBy, allZonesFull, canReach, neighbours, shortage, sosHelper, zoneProgress } from './store';
import type { GameState, MaterialId, Player } from './types';
import { ACTIVITIES, MATERIAL_IDS, ZONES, ZONE_IDS } from '../data/content';
import { BOT_PLAY_CHANCE, BOT_TICK_MS, COOP_MAX, MATERIAL_PRICE, REVIVE_WINDOW_MS } from '../data/balance';
import { capacity, carried, price, travelCost } from './world';
import { MATERIALS } from '../data/content';
import { MATERIAL_WEIGHT } from '../data/world';

const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
const later = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/** Materials this bot could put to use right now (open tasks it can reach). */
const neededBy = (s: GameState, bot: Player): MaterialId[] => [
  ...new Set(
    ZONE_IDS.filter((z) => canReach(s, bot.zone, z)).flatMap((z) =>
      s.zones[z].tasks.filter((t) => t.origin === 'incident' && t.contributed < t.required).map((t) => t.material),
    ),
  ),
];

/** One local simulated Iba's turn. Returns at most one action. */
function botTurn(s: GameState, bot: Player): Action | null {
  const me0 = s.players.find((p) => !p.isBot)!;
  const calling = s.sos.some((x) => x.from === bot.id && (x.status === 'open' || x.status === 'accepted'));
  const meBusy = s.sos.some((x) => x.to === me0.id && x.status === 'open') || !!s.helping;
  if (bot.downedAt) {
    // Crying: call you for help.
    if (!calling && !meBusy && bot.zone !== me0.zone && Math.random() < 0.25) return { type: 'sendSos', from: bot.id, to: me0.id };
    // After the revive window, a bot attempts its recovery challenge.
    return s.now - bot.downedAt > REVIVE_WINDOW_MS && Math.random() < 0.3 ? { type: 'recover', player: bot.id } : null;
  }

  // Answering your SOS: lend a hand on your continent.
  const helpingYou = s.sos.find((x) => x.to === bot.id && x.from === me0.id && x.status === 'accepted' && x.helpLeft > 0 && bot.zone === x.zone);
  if (helpingYou && Math.random() < 0.6) return { type: 'sosHelp', id: helpingYou.id };
  // Now and then an Iba struggling with its games calls you.
  if (!calling && !meBusy && bot.zone !== me0.zone && s.screen !== 'end' && Math.random() < 0.004) return { type: 'sendSos', from: bot.id, to: me0.id };

  const downedHere = s.players.find((p) => p.downedAt && p.id !== bot.id && p.zone === bot.zone);
  if (downedHere && bot.hearts >= 2 && Math.random() < 0.6) return { type: 'giveHeart', from: bot.id, to: downedHere.id };

  const scarce = shortage(s);
  if (!allZonesFull(s)) {
    const open = ZONE_IDS.filter((z) => canReach(s, bot.zone, z)).flatMap((z) =>
      // Continent tasks are only ever filled by you; simulated Ibas pitch in on incidents.
      s.zones[z].tasks.filter((t) => t.origin === 'incident' && t.contributed < t.required).map((t) => ({ zone: z, task: t })),
    );
    const usable = open.find((o) => bot.inventory[o.task.material] > 0);
    if (usable) return { type: 'contribute', player: bot.id, zone: usable.zone, task: usable.task.id };
    const affordable = neededBy(s, bot).filter((m) => m !== scarce && s.world.stock[m] >= 1 && bot.points >= price(s, m));
    if (affordable.length) return { type: 'buy', player: bot.id, material: pick(affordable) };

    // Drift towards zones that still need help — unless it's here answering your SOS.
    if (Math.random() < 0.05 && sosHelper(s) !== bot.id) {
      const options = neighbours(s.routes, bot.zone).filter((z) => travelCost(s, bot, z) <= bot.energy);
      if (!options.length) return null;
      const needier = options.filter((z) => zoneProgress(s.zones[z]) < 1);
      return { type: 'travel', player: bot.id, zone: pick(needier.length ? needier : options) };
    }
  }

  const me = s.players.find((p) => !p.isBot)!;

  // Occasionally ask nearby Ibas to join a co-op activity.
  const coopHere = ACTIVITIES.filter((a) => a.zone === bot.zone && a.coop && a.implemented);
  const anyOpen = s.requests.some((r) => r.status === 'open' && s.players.find((p) => p.id === r.from)?.isBot);
  if (coopHere.length && !anyOpen && canReach(s, me.zone, bot.zone) && Math.random() < 0.04) {
    return { type: 'sendRequest', player: bot.id, activity: pick(coopHere).id };
  }

  // Join another bot's activity already in progress if a slot is open.
  const joinable = s.requests.find(
    (r) => r.status === 'open' && r.from !== bot.id && !r.responses[bot.id] && s.players.find((p) => p.id === r.from)?.isBot &&
      canReach(s, bot.zone, r.zone) && acceptedBy(r).length + 1 < COOP_MAX,
  );
  if (joinable && Math.random() < 0.25) return { type: 'respondRequest', request: joinable.id, player: bot.id, accept: true };

  // Offer you a swap: something it has spare for something it needs and you hold.
  if (Math.random() < 0.025 && !s.trades.some((t) => t.status === 'open' && t.from === bot.id)) {
    const need = neededBy(s, bot).filter((m) => me.inventory[m] > 0 && bot.inventory[m] === 0);
    const spare = MATERIAL_IDS.filter((m) => bot.inventory[m] >= 1 && !neededBy(s, bot).includes(m));
    if (need.length && spare.length) {
      return { type: 'offerTrade', from: bot.id, to: me.id, give: { material: pick(spare), qty: 1 }, want: { material: pick(need), qty: 1 } };
    }
  }

  // Ask in chat for something it needs that you're carrying, offering a spare or points.
  if (Math.random() < 0.03 && !s.chat.some((c) => c.barter?.open && c.from !== me.id)) {
    const need = neededBy(s, bot).filter((m) => me.inventory[m] > 0 && bot.inventory[m] === 0);
    const spare = MATERIAL_IDS.filter((m) => bot.inventory[m] >= 1 && !neededBy(s, bot).includes(m));
    const m = need.length ? pick(need) : null;
    if (m && (spare.length || bot.points >= MATERIAL_PRICE[m])) return { type: 'barter', from: bot.id, need: m, give: spare.length ? pick(spare) : null };
  }

  if (Math.random() < BOT_PLAY_CHANCE) {
    const act = pick(ACTIVITIES.filter((a) => a.zone === bot.zone));
    return { type: 'activityResult', player: bot.id, activity: act.id, success: Math.random() < 0.8 };
  }
  return null;
}

const REPLIES = ['Sounds good!', 'Hmm, interesting…', 'I’m a bit busy, but I’ll look!', 'Good idea 🌱', 'Ha! 😂', 'Let’s do it!', 'Not sure about that one…'];
const EVENT_LINES: Record<string, string[]> = {
  resourceShift: ['Uh oh, shortage! Anyone want to trade?', 'I might have some spare to swap…'],
  incident: ['Did you see that warning?', 'Another problem popped up…'],
};

/** Drives the clock and the local simulated players. */
export function useSimulation(state: GameState, dispatch: (a: Action) => void) {
  const ref = useRef(state);
  ref.current = state;
  const handled = useRef(new Set<string>());
  const running = state.startedAt !== null && state.screen !== 'end' && state.screen !== 'menu';

  useEffect(() => {
    if (!running) return;
    const clock = setInterval(() => dispatch({ type: 'tick', now: Date.now() }), 500);
    const bots = setInterval(() => {
      const actors = ref.current.players.filter((p) => p.isBot);
      actors.forEach((bot, i) => {
        setTimeout(() => {
          const latest = ref.current;
          const b = latest.players.find((p) => p.id === bot.id);
          const act = b && botTurn(latest, b);
          if (act) dispatch(act);
        }, (BOT_TICK_MS / Math.max(1, actors.length)) * i);
      });
    }, BOT_TICK_MS);
    return () => {
      clearInterval(clock);
      clearInterval(bots);
    };
  }, [running, dispatch]);

  // Reactions: each request, trade, chat line and banner is handled once, after a short "thinking" delay.
  useEffect(() => {
    if (!running) return;
    const once = (key: string, delay: number, fn: () => void) => {
      if (handled.current.has(key)) return;
      handled.current.add(key);
      setTimeout(fn, delay);
    };
    const s = state;
    const me = s.players.find((p) => !p.isBot);
    if (!me) return;
    const bots = s.players.filter((p) => p.isBot);

    for (const r of s.requests.filter((x) => x.status === 'open' && x.from === me.id)) {
      for (const b of bots.filter((x) => canReach(s, x.zone, r.zone))) {
        once(`req-${r.id}-${b.id}`, later(1500, 5000), () => {
          const cur = ref.current;
          const bot = cur.players.find((p) => p.id === b.id)!;
          const accept = !bot.downedAt && Math.random() < 0.6;
          dispatch({ type: 'respondRequest', request: r.id, player: b.id, accept });
          if (!accept && Math.random() < 0.5) dispatch({ type: 'chat', from: b.id, kind: 'preset', text: 'Can’t right now, sorry!' });
        });
      }
    }

    for (const t of s.trades.filter((x) => x.status === 'open' && x.to !== me.id)) {
      once(`trade-${t.id}`, later(2000, 4500), () => {
        const cur = ref.current;
        const bot = cur.players.find((p) => p.id === t.to)!;
        const value = (q: { material: MaterialId; qty: number }) => MATERIAL_PRICE[q.material] * q.qty;
        const wantsGive = neededBy(cur, bot).includes(t.give.material);
        const fair = !t.want || value(t.give) >= value(t.want) * 0.9;
        const has = !t.want || bot.inventory[t.want.material] >= t.want.qty;
        const accept = has && (!t.want || fair || wantsGive || Math.random() < 0.3);
        dispatch({ type: 'respondTrade', trade: t.id, accept });
        dispatch({ type: 'chat', from: bot.id, kind: 'text', text: accept ? 'Deal! 🤝' : has ? 'Hmm, not quite worth it for me.' : 'I don’t have enough of that, sorry.' });
      });
    }

    // Your SOS calls: the Iba you chose answers after a moment.
    for (const c of s.sos.filter((x) => x.from === me.id && x.status === 'open')) {
      once(`sos-${c.id}`, later(2000, 5000), () => {
        const cur = ref.current;
        const bot = cur.players.find((p) => p.id === c.to)!;
        const yes = !bot.downedAt && Math.random() < 0.8;
        dispatch({ type: 'answerSos', id: c.id, accept: yes });
        dispatch({ type: 'chat', from: bot.id, kind: 'text', text: yes ? `Hang on, coming to ${ZONES[c.zone].name}! 🆘` : 'So sorry — I can’t leave right now 😢' });
      });
    }

    // Your barter asks: an Iba who has it (or can get it from their own shop) sends you an offer.
    for (const c of s.chat.filter((x) => x.from === me.id && x.barter?.open)) {
      once(`barter-${c.id}`, later(2000, 4500), () => {
        const cur = ref.current;
        const b = c.barter!;
        const msg = cur.chat.find((x) => x.id === c.id);
        if (!msg?.barter?.open) return;
        const live = cur.players.filter((p) => p.isBot && !p.downedAt);
        const holder = live.find((p) => p.inventory[b.need] > 0);
        const buyer = holder ? null : live.find((p) => shortage(cur) !== b.need && cur.world.stock[b.need] >= 1 && p.points >= price(cur, b.need) && carried(p) + MATERIAL_WEIGHT[b.need] <= capacity(p));
        const bot = holder ?? buyer;
        dispatch({ type: 'closeBarter', msg: c.id });
        if (!bot) {
          const any = pick(live);
          if (any) dispatch({ type: 'chat', from: any.id, kind: 'text', text: `Nobody has ${MATERIALS[b.need].icon} spare right now — try again in a bit.` });
          return;
        }
        if (buyer) dispatch({ type: 'buy', player: buyer.id, material: b.need });
        dispatch({ type: 'offerTrade', from: bot.id, to: me.id, give: { material: b.need, qty: 1 }, want: b.give ? { material: b.give, qty: 1 } : null, points: b.give ? undefined : b.points });
        dispatch({ type: 'chat', from: bot.id, kind: 'text', text: buyer ? `My shop has ${MATERIALS[b.need].icon} — sent you an offer 🤝` : `I've got ${MATERIALS[b.need].icon}! Sent you an offer 🤝` });
      });
    }

    const lastMine = [...s.chat].reverse().find((c) => c.from === me.id);
    if (lastMine) {
      once(`chat-${lastMine.id}`, later(1500, 3500), () => {
        const cur = ref.current;
        const myZone = cur.players.find((p) => p.id === me.id)!.zone;
        if (lastMine.kind === 'help' || lastMine.kind === 'barter') return; // answered above
        if (lastMine.text === 'Need help here!') {
          const helper = cur.players.find((p) => p.isBot && !p.downedAt && neighbours(cur.routes, p.zone).includes(myZone));
          if (helper && travelCost(cur, helper, myZone) <= helper.energy) {
            dispatch({ type: 'chat', from: helper.id, kind: 'preset', text: 'On my way!' });
            dispatch({ type: 'travel', player: helper.id, zone: myZone });
          }
          return;
        }
        if (Math.random() < 0.5) {
          const b = pick(cur.players.filter((p) => p.isBot && !p.downedAt));
          if (!b) return;
          dispatch(lastMine.kind === 'emoji'
            ? { type: 'chat', from: b.id, kind: 'emoji', text: lastMine.text }
            : { type: 'chat', from: b.id, kind: 'text', text: pick(REPLIES) });
        }
      });
    }

    const lastBanner = s.banners[s.banners.length - 1];
    if (lastBanner && EVENT_LINES[lastBanner.kind]) {
      once(`banner-${lastBanner.id}`, later(2500, 6000), () => {
        const b = pick(ref.current.players.filter((p) => p.isBot && !p.downedAt));
        if (b) dispatch({ type: 'chat', from: b.id, kind: 'text', text: pick(EVENT_LINES[lastBanner.kind]) });
      });
    }
  }, [state.requests, state.trades, state.chat, state.banners, state.sos, running, dispatch]); // eslint-disable-line react-hooks/exhaustive-deps
}
