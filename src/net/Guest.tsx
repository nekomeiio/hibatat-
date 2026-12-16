import { useEffect, useMemo, useRef, useState } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import type { GameState, IbaId } from '../game/types';
import type { Action } from '../game/store';
import { IBAS } from '../data/content';
import { Iba } from '../components/Iba';
import { Space } from '../components/ui';
import { ClickButton, MuteButton, musicPref, useMusic } from '../game/music';
import { clickPref, setSfxEnabled } from '../game/sfx';
import { GameShell } from '../App';
import { PING_MS, SILENT_MS, hostPeerId, peerOptions, type GuestMsg, type HostMsg, type LobbyInfo } from './link';

/** How long to wait for the host's game before saying the link didn't work. */
const CONNECT_TIMEOUT_MS = 20_000;
const ibaName = (id: IbaId) => IBAS.find((i) => i.id === id)!.name;
/** Back to playing on your own: the same page without the invite code. */
const leave = () => location.assign(import.meta.env.BASE_URL);

type Phase =
  | { kind: 'connecting' }
  | { kind: 'choose'; lobby: LobbyInfo; taken?: boolean }
  | { kind: 'waiting'; lobby: LobbyInfo; iba: IbaId }
  | { kind: 'playing'; iba: IbaId }
  | { kind: 'closed'; reason: string };

/** A friend who opened an invite link: join the host's game and play it from here. */
export function GuestApp({ code }: { code: string }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'connecting' });
  const [view, setView] = useState<GameState | null>(null);
  const [settings, setSettings] = useState<GameState['settings']>({ sound: true, reducedMotion: false, music: musicPref(), clicks: clickPref() });
  const conn = useRef<DataConnection | null>(null);
  const me = useRef<IbaId | null>(null);
  const over = useRef(false);

  useEffect(() => {
    const peer = new Peer(peerOptions);
    let settled = false;
    let heard = 0;
    let done = false;
    const close = (reason: string) => {
      settled = true;
      if (done) return;
      done = true;
      peer.destroy();
      // Once the game is over, stay on the results: the host leaving afterwards is expected.
      if (!over.current) setPhase({ kind: 'closed', reason });
    };
    // Heartbeat: say hello to the host, and notice if the host goes quiet.
    const beat = setInterval(() => {
      if (heard && Date.now() - heard > SILENT_MS) close('The connection to the host was lost.');
      else if (conn.current?.open) conn.current.send({ t: 'ping' } satisfies GuestMsg);
    }, PING_MS);
    const timeout = setTimeout(() => { if (!settled) close("Couldn't reach that game. The host may have closed it, or the link has expired."); }, CONNECT_TIMEOUT_MS);
    peer.on('open', () => {
      const c = peer.connect(hostPeerId(code), { reliable: true, serialization: 'json' });
      conn.current = c;
      c.on('data', (raw) => {
        const msg = raw as HostMsg;
        settled = true;
        heard = Date.now();
        if (msg.t === 'lobby') {
          setPhase((p) => (p.kind === 'waiting' ? { ...p, lobby: msg.lobby } : p.kind === 'playing' ? p : { kind: 'choose', lobby: msg.lobby }));
        } else if (msg.t === 'welcome') {
          me.current = msg.iba;
          setPhase((p) => (p.kind === 'choose' ? { kind: 'waiting', lobby: p.lobby, iba: msg.iba } : p));
        } else if (msg.t === 'taken') {
          setPhase((p) => (p.kind === 'choose' ? { ...p, taken: true } : p));
        } else if (msg.t === 'state') {
          setView(msg.s);
          over.current = !!msg.s.endReason;
          setPhase((p) => (p.kind === 'playing' ? p : { kind: 'playing', iba: msg.s.me! }));
        } else if (msg.t === 'closed') {
          close(msg.reason);
        }
      });
      c.on('close', () => close('The host closed the game.'));
      c.on('error', () => close('The connection to the host was lost.'));
    });
    peer.on('error', (e) => {
      const type = (e as { type?: string }).type;
      close(type === 'peer-unavailable' ? "That game isn't open any more. Ask your friend for a new link." : "Couldn't connect. Check your internet connection and try the link again.");
    });
    return () => { clearTimeout(timeout); clearInterval(beat); peer.destroy(); };
  }, [code]);

  const sendMsg = (m: GuestMsg) => conn.current?.open && conn.current.send(m);
  // Your moves go to the host; settings stay on this device; leaving the game takes you back to your own menu.
  const dispatch = useMemo(() => (a: Action) => {
    if (a.type === 'settings') { setSettings((s) => ({ ...s, ...a.patch })); return; }
    if (a.type === 'reset' || (a.type === 'nav' && (a.screen === 'menu' || a.screen === 'select' || a.screen === 'lobby'))) {
      if (a.type === 'reset' || confirm('Leave this game? Your Iba will be handed to a simulated player.')) leave();
      return;
    }
    sendMsg({ t: 'act', a });
  }, []);

  // Dev-only handle for automated playtesting.
  if (import.meta.env.DEV) (window as unknown as { __guest: unknown }).__guest = { phase, view, dispatch };
  if (phase.kind === 'playing' && view) return <GameShell state={{ ...view, settings }} dispatch={dispatch} />;
  return <GuestLobby phase={phase} settings={settings} onSettings={(p) => setSettings((s) => ({ ...s, ...p }))} onClaim={(iba) => sendMsg({ t: 'claim', iba })} />;
}

function GuestLobby({ phase, settings, onSettings, onClaim }: {
  phase: Phase; settings: GameState['settings']; onSettings: (p: Partial<GameState['settings']>) => void; onClaim: (iba: IbaId) => void;
}) {
  const [pick, setPick] = useState<IbaId | null>(null);
  // The opener plays while you join, just as on the menus.
  useMusic({ screen: 'lobby', startedAt: null, settings });
  useEffect(() => setSfxEnabled(settings.sound && settings.music !== false, settings.clicks !== false), [settings.sound, settings.music, settings.clicks]);
  const lobby = phase.kind === 'choose' || phase.kind === 'waiting' ? phase.lobby : null;
  const host = lobby?.host ? ibaName(lobby.host) : 'your friend';
  const open = phase.kind === 'choose' ? phase.lobby.open : [];
  const chosen = pick && open.includes(pick) ? pick : null;

  return (
    <>
    <div className="screen lobby join">
      <Space variant="earth" />
      {phase.kind === 'connecting' && (
        <>
          <h2 className="screen-title">Joining the game…</h2>
          <p className="screen-sub" aria-live="polite">Connecting to your friend's game.</p>
        </>
      )}
      {phase.kind === 'closed' && (
        <>
          <h2 className="screen-title">Can't join</h2>
          <p className="screen-sub" aria-live="polite">{phase.reason}</p>
          <div className="row"><button className="btn btn--gold btn--lg" onClick={leave}>Play on your own</button></div>
        </>
      )}
      {phase.kind === 'choose' && (
        <>
          <h2 className="screen-title">{phase.lobby.started ? 'Join the game' : 'Join the landing party'}</h2>
          <p className="screen-sub" aria-live="polite">
            {!open.length
              ? `${host}'s game is full right now.`
              : phase.lobby.started
              ? `${host}'s game has already landed on Earth. Pick an Iba to take over from a simulated player.`
              : `${host} invited you to save Earth together. Pick your Iba.`}
            {phase.taken && ' That Iba was just taken — pick another.'}
          </p>
          {open.length > 0 && (
            <>
              <div className="select-grid join__grid">
                {open.map((id) => (
                  <button key={id} className={`select-card ${chosen === id ? 'is-chosen' : ''}`} onClick={() => setPick(id)} aria-pressed={chosen === id}>
                    <Iba id={id} size={120} mood={chosen === id ? 'happy' : 'idle'} />
                    <strong>{ibaName(id)}</strong>
                  </button>
                ))}
              </div>
              <div className="row">
                <button className="btn btn--gold btn--lg" disabled={!chosen} onClick={() => chosen && onClaim(chosen)}>{chosen ? `Join as ${ibaName(chosen)}` : 'Pick an Iba'}</button>
              </div>
            </>
          )}
          {!open.length && <div className="row"><button className="btn btn--gold btn--lg" onClick={leave}>Play on your own</button></div>}
        </>
      )}
      {phase.kind === 'waiting' && (
        <>
          <h2 className="screen-title">Landing party</h2>
          <p className="screen-sub" aria-live="polite">You're in as {ibaName(phase.iba)}! Waiting for {host} to launch to Earth…</p>
          <div className="pods">
            {Array.from({ length: phase.lobby.size }, (_, i) => {
              const id = i === 0 ? phase.lobby.host : phase.lobby.guests[i - 1] ?? null;
              const you = id === phase.iba;
              return (
                <div key={i} className={`pod ${you ? 'pod--you' : ''}`}>
                  <div className="pod__glass">{id && <Iba id={id} size={140} mood={you ? 'happy' : 'idle'} />}</div>
                  <div className="pod__plate">
                    {id ? (
                      <>
                        <strong>{ibaName(id)}</strong>
                        <span className={`tag ${you ? 'tag--you' : 'tag--online'}`}>{you ? 'You' : i === 0 ? 'Host' : 'Joined'}</span>
                      </>
                    ) : (
                      <>
                        <strong>Simulated Iba</strong>
                        <span className="tag tag--bot">🤖 Simulated</span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
    <MuteButton on={settings.music !== false} onToggle={() => onSettings({ music: settings.music === false })} />
    <ClickButton on={settings.clicks !== false} onToggle={() => onSettings({ clicks: settings.clicks === false })} />
    </>
  );
}
