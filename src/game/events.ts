import type { GameState, MajorEventKind, MaterialId, ZoneId } from './types';
import { INCIDENTS, MATERIALS, MATERIAL_IDS, ZONES, ZONE_IDS } from '../data/content';
import { EVENT_GAP_MS, FIRST_EVENT_MS, INCIDENT_RELIEF, REQUEST_TTL_MS, RESOURCE_SHIFT_MS } from '../data/balance';
import { banner, between, log, nextId, shuffle, system, updatePlayer, zoneProgress } from './helpers';

// Recurring incidents and the major event (Resource Shift) are separate systems.
// Incidents are triggered by the world simulation (environmental pressure, see world.ts);
// major events run on their own schedule here. Neither reads or changes the other's state.

const KINDS: MajorEventKind[] = ['resourceShift'];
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

export function startEvent(s: GameState, kind: MajorEventKind): GameState {
  if (s.events.active) s = endEvent(s);
  const started = kind === 'resourceShift' ? startResourceShift(s) : s;
  if (started === s) return { ...s, events: { ...s.events, nextAt: s.now + 30_000 } };
  return { ...started, events: { ...started.events, count: started.events.count + 1 } };
}

export function endEvent(s: GameState): GameState {
  const ev = s.events.active;
  if (!ev) return s;
  let next: GameState = s;
  if (ev.kind === 'resourceShift') {
    next = banner(next, { kind: 'eventEnd', title: 'Supplies restored', body: `${MATERIALS[ev.material].icon} ${MATERIALS[ev.material].name} are back at every station.` });
  }
  const queue = [...KINDS];
  return { ...next, events: { ...next.events, active: null, queue, nextAt: s.now + between(EVENT_GAP_MS) } };
}

/** Runs on every clock tick. */
export function direct(s: GameState): GameState {
  if (!s.startedAt || s.screen === 'end') return s;
  let next = s;
  const ev = next.events.active;
  if (ev && next.now >= ev.until) next = endEvent(next);
  else if (!ev && next.now >= next.events.nextAt) next = startEvent(next, 'resourceShift');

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
