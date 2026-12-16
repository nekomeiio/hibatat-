/**
 * Sound effects, played through Web Audio so they start instantly: a click on every button, the
 * explosion when the Earth blows up in the oops clip, and a fanfare when Earth is 100% restored. Browsers only allow sound after the player has
 * clicked, so the audio engine wakes on the first click.
 */
type Sfx = 'click' | 'explosion' | 'victory';
const VOLUME: Record<Sfx, number> = { click: 0.55, explosion: 0.95, victory: 0.9 };

let ctx: AudioContext | null = null;
const buffers = new Map<Sfx, AudioBuffer>();
let effectsOn = true;
let clicksOn = true;

/** Sound effects follow Settings → Sound effects and the corner mute button; button clicks can also be turned off on their own. */
export const setSfxEnabled = (effects: boolean, clicks: boolean) => { effectsOn = effects; clicksOn = effects && clicks; };

/** Whether button clicks are on is remembered on this device. */
const CLICK_KEY = 'hibatat-click-sounds';
export const clickPref = () => { try { return localStorage.getItem(CLICK_KEY) !== '0'; } catch { return true; } };
export const saveClickPref = (on: boolean) => { try { localStorage.setItem(CLICK_KEY, on ? '1' : '0'); } catch { /* just this session */ } };

function engine() {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
    for (const name of ['click', 'explosion', 'victory'] as Sfx[]) {
      fetch(`/sfx/${name}.m4a`).then((r) => r.arrayBuffer()).then((b) => ctx!.decodeAudioData(b)).then((buf) => buffers.set(name, buf)).catch(() => {});
    }
  }
  return ctx;
}

export function playSfx(name: Sfx, delayMs = 0) {
  if (!(name === 'click' ? clicksOn : effectsOn)) return;
  const c = engine();
  const buf = buffers.get(name);
  if (!c || !buf) return;
  if (c.state === 'suspended') c.resume().catch(() => {});
  const src = c.createBufferSource();
  const gain = c.createGain();
  gain.gain.value = VOLUME[name];
  src.buffer = buf;
  src.connect(gain).connect(c.destination);
  src.start(c.currentTime + delayMs / 1000);
}

/** Anything you can press makes a click: buttons, cards and links (not disabled ones). */
const PRESSABLE = 'button, [role="button"], a[href], summary, label.toggle';

export function initSfx() {
  engine();
  // Wake the audio engine on the first interaction (browser rule), and click on every press.
  const wake = () => { if (ctx?.state === 'suspended') ctx.resume().catch(() => {}); };
  window.addEventListener('pointerdown', wake, { capture: true });
  window.addEventListener('keydown', wake, { capture: true });
  document.addEventListener('click', (e) => {
    const el = (e.target as Element | null)?.closest?.(PRESSABLE) as HTMLButtonElement | null;
    if (el && !el.disabled && el.getAttribute('aria-disabled') !== 'true') playSfx('click');
  }, { capture: true });
}
