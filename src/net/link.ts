import { createContext, useContext, useEffect, useRef, useState } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import type { GameState, IbaId } from '../game/types';
import type { Action } from '../game/store';
import { IBAS } from '../data/content';
import { openIbas, withSeat, type Root, type RootAction } from './seats';

/**
 * Invite links: the host's browser registers a short code with the free PeerJS broker, and friends'
 * browsers connect to it directly (browser to browser). The host sends each friend their own view of
 * the game; friends send back what they do.
 */
const PREFIX = 'hibatat-game-';
/** How often a friend's view is refreshed at most. */
const SEND_GAP_MS = 120;

export type LobbyInfo = { host: IbaId | null; guests: IbaId[]; size: number; started: boolean; ended: boolean; open: IbaId[] };
export type HostMsg =
  | { t: 'lobby'; lobby: LobbyInfo }
  | { t: 'welcome'; iba: IbaId }
  | { t: 'taken' }
  | { t: 'state'; s: GameState }
  | { t: 'closed'; reason: string }
  | { t: 'ping' };
export type GuestMsg = { t: 'claim'; iba: IbaId } | { t: 'act'; a: Action } | { t: 'ping' };

/**
 * Heartbeat: both sides say hello every PING_MS. A browser that's been closed or lost its connection can
 * take a long time to be noticed otherwise, so after SILENT_MS without a word the other side counts as gone.
 */
export const PING_MS = 3000;
export const SILENT_MS = 12_000;

export const peerOptions = { debug: 1 as const };
export const hostPeerId = (code: string) => PREFIX + code;
export const inviteLink = (code: string) => `${location.origin}${import.meta.env.BASE_URL}?join=${code}`;
const newCode = () => Math.random().toString(36).slice(2, 8);

const lobbyInfo = (r: Root): LobbyInfo => ({
  host: r.game.me, guests: r.lobby, size: r.game.lobbySize, started: !!r.game.startedAt, ended: !!r.game.endReason,
  open: openIbas(r, IBAS.map((i) => i.id)),
});

export type Invite = { status: 'off' | 'starting' | 'ready' | 'error'; link: string | null; retry: () => void };
type Conn = { conn: DataConnection; iba: IbaId | null; lastSent: number; timer: number | null; lobbyKey: string; heard: number; gone?: () => void };

/** The host side of online play. The invite link is made the first time the lobby opens and lasts while the tab is open. */
export function useHostSession(root: Root, send: (a: RootAction) => void): Invite {
  const [status, setStatus] = useState<Invite['status']>('off');
  const [code, setCode] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(root);
  latest.current = root;
  const conns = useRef(new Map<string, Conn>());
  const wanted = root.game.screen === 'lobby' || status !== 'off';

  // Everything a friend should see right now.
  const push = (c: Conn) => {
    if (!c.conn.open) return;
    const r = latest.current;
    const seat = c.iba && r.seats[c.iba];
    if (seat) {
      c.conn.send({ t: 'state', s: withSeat(r.game, seat) } satisfies HostMsg);
      c.lastSent = Date.now();
      return;
    }
    if (c.iba && !r.lobby.includes(c.iba)) {
      // They were playing, and the host has started over.
      c.conn.send({ t: 'closed', reason: r.game.endReason ? 'The game is over — thanks for playing!' : 'The host has left this game.' } satisfies HostMsg);
      c.iba = null;
      return;
    }
    const lobby = lobbyInfo(r);
    const key = JSON.stringify(lobby);
    if (key === c.lobbyKey) return;
    c.lobbyKey = key;
    c.conn.send({ t: 'lobby', lobby } satisfies HostMsg);
  };
  const schedule = (c: Conn) => {
    if (c.timer !== null) return;
    const wait = Math.max(0, SEND_GAP_MS - (Date.now() - c.lastSent));
    c.timer = window.setTimeout(() => { c.timer = null; push(c); }, wait);
  };

  useEffect(() => {
    if (!wanted) return;
    const id = newCode();
    const peer = new Peer(hostPeerId(id), peerOptions);
    setStatus('starting');
    peer.on('open', () => { setCode(id); setStatus('ready'); });
    peer.on('error', (e) => {
      // Someone already has this code (very unlikely): try another.
      if ((e as { type?: string }).type === 'unavailable-id') { peer.destroy(); setAttempt((n) => n + 1); return; }
      if (!peer.open) setStatus('error');
    });
    // The broker connection can drop (sleeping laptop, flaky Wi-Fi): reconnect so new friends can still join.
    peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
    peer.on('connection', (conn) => {
      const c: Conn = { conn, iba: null, lastSent: 0, timer: null, lobbyKey: '', heard: Date.now() };
      conns.current.set(conn.connectionId, c);
      conn.on('open', () => push(c));
      conn.on('data', (raw) => {
        const msg = raw as GuestMsg;
        c.heard = Date.now();
        if (msg.t === 'claim') {
          if (c.iba || !openIbas(latest.current, IBAS.map((i) => i.id)).includes(msg.iba)) { conn.send({ t: 'taken' } satisfies HostMsg); return; }
          c.iba = msg.iba;
          send({ type: 'join', iba: msg.iba });
          conn.send({ t: 'welcome', iba: msg.iba } satisfies HostMsg);
        } else if (msg.t === 'act' && c.iba) {
          send({ type: 'remote', from: c.iba, a: msg.a });
          // Show them the result straight away.
          c.lastSent = 0;
        }
      });
      const gone = () => {
        if (!conns.current.has(conn.connectionId)) return;
        if (c.timer !== null) clearTimeout(c.timer);
        conns.current.delete(conn.connectionId);
        if (c.iba) send({ type: 'leave', iba: c.iba });
        conn.close();
      };
      c.gone = gone;
      conn.on('close', gone);
      conn.on('error', gone);
    });
    const beat = window.setInterval(() => {
      for (const c of [...conns.current.values()]) {
        if (Date.now() - c.heard > SILENT_MS) c.gone?.();
        else if (c.conn.open) c.conn.send({ t: 'ping' } satisfies HostMsg);
      }
    }, PING_MS);
    const onUnload = () => peer.destroy();
    window.addEventListener('pagehide', onUnload);
    return () => { clearInterval(beat); window.removeEventListener('pagehide', onUnload); peer.destroy(); conns.current.clear(); setStatus('off'); setCode(null); };
    // The session is made once; it doesn't restart as the game changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, attempt]);

  // Every change to the game reaches each friend (at most every SEND_GAP_MS).
  useEffect(() => {
    for (const c of conns.current.values()) schedule(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root]);

  return { status, link: code ? inviteLink(code) : null, retry: () => setAttempt((n) => n + 1) };
}

/** What the lobby and character select need to know about the online session. */
export type NetInfo = { invite: Invite; lobby: IbaId[] };
export const NetCtx = createContext<NetInfo | null>(null);
export const useNet = () => useContext(NetCtx);
