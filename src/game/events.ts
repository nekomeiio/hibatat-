import type { GameState, MajorEventKind, MaterialId, ZoneId } from './types';
import { INCIDENTS, MATERIALS, MATERIAL_IDS, START_ROUTES, ZONES, ZONE_IDS } from '../data/content';
import {
  EVENT_GAP_MS, EXCHANGE_SHARE, FIRST_EVENT_MS, GREAT_EXCHANGE_MS, INCIDENT_RELIEF,
  REQUEST_TTL_MS, RESOURCE_SHIFT_MS, SHIFTING_EARTH_MS,
} from '../data/balance';
import { regionsOf } from '../data/world';
import { banner, between, capName, log, neighbours, nextId, sameRoute, shuffle, system, updatePlayer, zoneProgress } from './helpers';

// Recurring incidents and the three major rule changes are separate systems.
// Incidents are triggered by the world simulation (environmental pressure, see world.ts);
// major events run on their own schedule here. Neither reads or changes the other's state.

const KINDS: MajorEventKind[] = ['resourceShift', 'shiftingEarth', 'greatExchange'];
const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

export const initialDirector = (now: number): Pick<GameState, 'incidents' | 'events'> => ({
  incidents: { active: {} },
  events: { nextAt: now + FIRST_EVENT_MS, queue: shuffle(KINDS), active: null, count: 0 },
});

// ---------- recurring incidents ----------

export function spawnIncident(s: GameState, zone?: ZoneId, cause = 'Damage elsewhere on the planet has caught up with this zone.'): GameState {
  const free = ZONE_IDS.filter((z) => !s.incidents.active[z]);
  if (!free.length) return s;
  // Prefer zones already restored: Earth is never permanently finished.
  const restored = free.filter((z) => zoneProgress(s.zones[z]) >= 1);
  const z = zone && free.includes(zone) ? zone : pick(restored.length && Math.random() < 0.7 ? restored : free);
  const def = INCIDENTS[z];
  const task = { id: `inc-${z}-${nextId()}`, label: def.label, material: def.material, required: def.required, contributed: 0, origin: 'incident' as const };
  let next: GameState = {
    ...s,
    zones: { ...s.zones, [z]: { ...s.zones[z], tasks: [...s.zones[z].tasks, task] } },
    incidents: { ...s.incidents, active: { ...s.incidents.active, [z]: { taskId: task.id, label: def.label, since: s.now, cause } } },
  };
  next = banner(next, { kind: 'incident', title: `Incident in ${ZONES[z].name}`, body: `${def.warning} ${cause} New task: ${def.label}.` });
  next = log(next, `Warning: ${def.warning} (${ZONES[z].name})`, 'warn');
  return next;
}

/** Called after a contribution; clears the warning once the incident's task is complete. */
export function resolveIncident(s: GameState, zone: ZoneId): GameState {
  const inc = s.incidents.active[zone];
  const task = inc && s.zones[zone].tasks.find((t) => t.id === inc.taskId);
  if (!inc || !task || task.contributed < task.required) return s;
  const active = { ...s.incidents.active };
  delete active[zone];
  const pressure = { ...s.world.pressure, [zone]: Math.max(0, s.world.pressure[zone] - INCIDENT_RELIEF) };
  return log({ ...s, incidents: { ...s.incidents, active }, world: { ...s.world, pressure } }, `${inc.label} — resolved! ${ZONES[zone].name} is safe again.`, 'good');
}

// ---------- major events ----------

const connected = (routes: [ZoneId, ZoneId][]) => {
  const seen = new Set<ZoneId>([ZONE_IDS[0]]);
  const q: ZoneId[] = [ZONE_IDS[0]];
  while (q.length) for (const n of neighbours(routes, q.shift()!)) if (!seen.has(n)) seen.add(n), q.push(n);
  return seen.size === ZONE_IDS.length;
};

function startResourceShift(s: GameState): GameState {
  const needed = ZONE_IDS.flatMap((z) => s.zones[z].tasks.filter((t) => t.contributed < t.required).map((t) => t.material));
  const material: MaterialId = pick(needed.length ? needed : MATERIAL_IDS);
  const m = MATERIALS[material];
  let next: GameState = { ...s, events: { ...s.events, active: { kind: 'resourceShift', material, until: s.now + RESOURCE_SHIFT_MS, claimed: [] } } };
  next = banner(next, {
    kind: 'resourceShift',
    title: 'Resource Shift',
    body: `A shortage has hit: ${m.icon} ${m.name} can't be bought for a while. Trade with other Ibas, or finish any activity for one emergency supply.`,
  });
  return log(next, `Resource Shift: ${m.name} are temporarily unavailable.`, 'warn');
}

function startShiftingEarth(s: GameState): GameState {
  const all = ZONE_IDS.flatMap((a, i) => ZONE_IDS.slice(i + 1).map((b) => [a, b] as [ZoneId, ZoneId]));
  for (let attempt = 0; attempt < 60; attempt++) {
    const closed = shuffle(s.routes).slice(0, 2);
    const opened = shuffle(all.filter((r) => !s.routes.some((x) => sameRoute(x, r)))).slice(0, 2);
    const routes = [...s.routes.filter((r) => !closed.some((c) => sameRoute(c, r))), ...opened];
    if (!connected(routes)) continue;
    const name = ([a, b]: [ZoneId, ZoneId]) => `${ZONES[a].name}–${ZONES[b].name}`;
    let next: GameState = { ...s, routes, events: { ...s.events, active: { kind: 'shiftingEarth', closed, opened, until: s.now + SHIFTING_EARTH_MS } } };
    next = banner(next, {
      kind: 'shiftingEarth',
      title: 'Shifting Earth',
      body: `The ground rumbles! Closed: ${closed.map(name).join(', ')}. New routes: ${opened.map(name).join(', ')}.`,
    });
    return log(next, `Shifting Earth: routes ${closed.map(name).join(' and ')} closed; ${opened.map(name).join(' and ')} opened.`, 'warn');
  }
  return s;
}

function startGreatExchange(s: GameState): GameState {
  // Never move someone mid-activity or downed. Pick players from distinct zones and rotate them,
  // so every zone keeps the same number of Ibas — no overcrowding.
  const eligible = shuffle(s.players.filter((p) => !p.downedAt && !(p.isBot === false && s.screen === 'activity')));
  const cap = Math.min(s.players.length - 1, Math.max(2, Math.floor(s.players.length * EXCHANGE_SHARE)));
  const chosen: typeof eligible = [];
  for (const p of eligible) if (chosen.length < cap && !chosen.some((c) => c.zone === p.zone)) chosen.push(p);
  if (chosen.length < 2) return s;
  const moves = chosen.map((p, i) => ({ player: p.id, from: p.zone, to: chosen[(i + 1) % chosen.length].zone }));
  let next: GameState = { ...s, events: { ...s.events, active: { kind: 'greatExchange', moves, until: s.now + GREAT_EXCHANGE_MS } } };
  for (const m of moves) next = updatePlayer(next, m.player, (p) => ({ ...p, zone: m.to, region: regionsOf(m.to)[0].id }));
  // Requests tied to a zone the host just left no longer make sense.
  next = { ...next, requests: next.requests.map((r) => (r.status === 'open' && moves.some((m) => m.player === r.from) ? { ...r, status: 'closed' } : r)) };
  const me = moves.find((m) => !s.players.find((p) => p.id === m.player)!.isBot);
  const others = moves.filter((m) => m !== me).map((m) => capName(m.player)).join(', ');
  next = banner(next, {
    kind: 'greatExchange',
    title: 'The Great Exchange',
    body: me
      ? `A shimmering portal whisks you to ${ZONES[me.to].name}! Its unfinished restoration work is now in your hands.${others ? ` ${others} also moved.` : ''}`
      : `A portal flashes across the planet. ${others} have been transported to new zones.`,
  });
  if (me && (next.screen === 'zone' || next.screen === 'map')) next = { ...next, screen: 'zone' };
  return log(next, `The Great Exchange moved ${moves.map((m) => `${capName(m.player)} → ${ZONES[m.to].name}`).join(', ')}.`, 'warn');
}

export function startEvent(s: GameState, kind: MajorEventKind): GameState {
  if (s.events.active) s = endEvent(s);
  const started = kind === 'resourceShift' ? startResourceShift(s) : kind === 'shiftingEarth' ? startShiftingEarth(s) : startGreatExchange(s);
  if (started === s) return { ...s, events: { ...s.events, nextAt: s.now + 30_000 } };
  return { ...started, events: { ...started.events, count: started.events.count + 1 } };
}

export function endEvent(s: GameState): GameState {
  const ev = s.events.active;
  if (!ev) return s;
  let next: GameState = s;
  if (ev.kind === 'resourceShift') {
    next = banner(next, { kind: 'eventEnd', title: 'Supplies restored', body: `${MATERIALS[ev.material].icon} ${MATERIALS[ev.material].name} are back at every station.` });
  } else if (ev.kind === 'shiftingEarth') {
    next = banner({ ...next, routes: START_ROUTES }, { kind: 'eventEnd', title: 'The land settles', body: 'The original routes between zones are open again.' });
  }
  const queue = next.events.queue.length > 1 ? next.events.queue.slice(1) : shuffle(KINDS.filter((k) => k !== ev.kind)).concat(ev.kind);
  return { ...next, events: { ...next.events, active: null, queue, nextAt: s.now + between(EVENT_GAP_MS) } };
}

/** Runs on every clock tick. */
export function direct(s: GameState): GameState {
  if (!s.startedAt || s.screen === 'end') return s;
  let next = s;
  const ev = next.events.active;
  if (ev && next.now >= ev.until) next = endEvent(next);
  else if (!ev && next.now >= next.events.nextAt) next = startEvent(next, next.events.queue[0]);

  // Expire unanswered activity requests. A simulated host whose group formed plays it out off-screen.
  // Your own request stays open once someone has accepted, until you start or cancel it.
  const mine = (r: (typeof next.requests)[number]) => next.players.find((p) => p.id === r.from)?.isBot === false;
  const stale = next.requests.filter(
    (r) => r.status === 'open' && next.now - r.createdAt > REQUEST_TTL_MS && !(mine(r) && Object.values(r.responses).includes('accepted')),
  );
  if (stale.length) {
    next = { ...next, requests: next.requests.map((r) => (stale.includes(r) ? { ...r, status: 'closed' } : r)) };
    for (const r of stale) {
      const host = next.players.find((p) => p.id === r.from);
      const joined = Object.entries(r.responses).filter(([, v]) => v === 'accepted').map(([k]) => k);
      if (host?.isBot && joined.length) {
        for (const id of [r.from, ...joined]) next = updatePlayer(next, id, (p) => ({ ...p, points: p.points + 20 }));
      } else if (host && !host.isBot) {
        next = system(next, 'Your activity request expired.');
      }
    }
  }
  return next;
}
