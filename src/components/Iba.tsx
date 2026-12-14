import type { IbaId, Mood } from '../game/types';
import { IBAS } from '../data/content';

/**
 * The Ibas, drawn from the supplied character sheet. Moods are expressed through motion and small
 * overlays (sparkles, sweat, tears) so the original artwork is never redrawn.
 */
export function Iba({ id, mood = 'idle', size = 96, flip = false }: { id: IbaId; mood?: Mood; size?: number; flip?: boolean }) {
  const def = IBAS.find((i) => i.id === id)!;
  return (
    <span
      className={`iba iba--${mood}`}
      style={{ width: size, height: size, ['--s' as string]: `${size}px` }}
      role="img"
      aria-label={mood === 'downed' ? `${def.name} is downed` : def.name}
    >
      <span className="iba__shadow" />
      <span className="iba__body" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
        <img src={`/ibas/${id}.png`} alt="" draggable={false} />
      </span>
      {mood === 'celebrate' && (
        <span className="iba__fx iba__fx--sparkle" aria-hidden>
          <i>✦</i><i>✧</i><i>✦</i>
        </span>
      )}
      {mood === 'happy' && <span className="iba__fx iba__fx--heart" aria-hidden>♥</span>}
      {mood === 'worried' && <span className="iba__fx iba__fx--sweat" aria-hidden />}
      {mood === 'surprised' && <span className="iba__fx iba__fx--bang" aria-hidden>!</span>}
      {mood === 'downed' && (
        <span className="iba__fx iba__fx--tears" aria-hidden>
          <i /><i />
        </span>
      )}
    </span>
  );
}
