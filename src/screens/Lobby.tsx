import { useMemo, useState } from 'react';
import { shuffle, useGame } from '../game/store';
import { IBAS } from '../data/content';
import { Iba } from '../components/Iba';
import { Space } from '../components/ui';
import { useNet } from '../net/link';

export function Lobby() {
  const { state, dispatch } = useGame();
  const net = useNet();
  // Friends who joined by invite link fill the first pods; simulated Ibas fill the rest.
  const friends = net?.lobby ?? [];
  const shuffled = useMemo(() => shuffle(IBAS.filter((i) => i.id !== state.me)), [state.me]);
  const others = shuffled.filter((i) => !friends.includes(i.id));
  const minSize = Math.max(3, friends.length + 1);
  if (!state.me) return null;

  return (
    <div className="screen lobby">
      <Space variant="earth" />
      <h2 className="screen-title">Landing party</h2>
      <p className="screen-sub">3–6 Ibas per session. Invite friends with the link below — any pods they don't fill are taken by simulated Ibas.</p>
      {net && <InviteCard invite={net.invite} />}
      <div className="lobby__count">
        <button className="icon-btn" onClick={() => dispatch({ type: 'lobbySize', size: state.lobbySize - 1 })} disabled={state.lobbySize <= minSize} aria-label="Fewer players">−</button>
        <span><b>{state.lobbySize}</b> Ibas</span>
        <button className="icon-btn" onClick={() => dispatch({ type: 'lobbySize', size: state.lobbySize + 1 })} disabled={state.lobbySize >= 6} aria-label="More players">+</button>
      </div>
      <div className="pods">
        {Array.from({ length: 6 }, (_, i) => {
          const open = i >= state.lobbySize;
          const friend = i > 0 && i <= friends.length;
          const iba = i === 0 ? state.me! : friend ? friends[i - 1] : others[i - 1 - friends.length].id;
          return (
            <div key={i} className={`pod ${open ? 'pod--open' : ''} ${i === 0 ? 'pod--you' : ''}`}>
              <div className="pod__glass">{!open && <Iba id={iba} size={160} mood={i === 0 ? 'happy' : 'idle'} />}</div>
              <div className="pod__plate">
                {open ? <span className="muted">Empty pod</span> : (
                  <>
                    <strong>{IBAS.find((x) => x.id === iba)!.name}</strong>
                    <span className={`tag ${i === 0 ? 'tag--you' : friend ? 'tag--online' : 'tag--bot'}`}>{i === 0 ? 'You' : friend ? 'Joined' : '🤖 Simulated'}</span>
                    <span className="tag tag--ready">Ready</span>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="row">
        <button className="btn btn--ghost" onClick={() => dispatch({ type: 'nav', screen: 'select' })}>Change Iba</button>
        <button className="btn btn--gold btn--lg" onClick={() => dispatch({ type: 'start', others: others.map((o) => o.id) })}>Launch to Earth</button>
      </div>
    </div>
  );
}

/** The invite link for friends: copy it, or share it straight from the device. */
function InviteCard({ invite }: { invite: { status: string; link: string | null; retry: () => void } }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!invite.link) return;
    try { await navigator.clipboard.writeText(invite.link); } catch {
      // Clipboard blocked: select the text so it can be copied by hand.
      (document.getElementById('invite-link') as HTMLInputElement | null)?.select();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const share = () => invite.link && navigator.share?.({ title: 'Hibatat', text: 'Come save Earth with me in Hibatat!', url: invite.link }).catch(() => {});
  return (
    <div className="invite" role="group" aria-label="Invite friends">
      <span className="invite__label">Invite friends</span>
      {invite.status === 'ready' && invite.link ? (
        <>
          <input id="invite-link" className="invite__link" readOnly value={invite.link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
          <button className="btn btn--gold invite__btn" onClick={copy}>{copied ? 'Copied!' : 'Copy link'}</button>
          {'share' in navigator && <button className="btn btn--ghost invite__btn" onClick={share}>Share</button>}
        </>
      ) : invite.status === 'error' ? (
        <>
          <span className="invite__status">Couldn't make a link — check your internet connection.</span>
          <button className="btn btn--ghost invite__btn" onClick={invite.retry}>Try again</button>
        </>
      ) : (
        <span className="invite__status" aria-live="polite">Making your invite link…</span>
      )}
    </div>
  );
}
