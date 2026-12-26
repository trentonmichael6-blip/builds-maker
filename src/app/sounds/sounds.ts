/**
 * Small interface sounds, made in the browser so there is nothing to download.
 * They only play after a click, a key press or a finished action, never on hover.
 */
export interface SoundSettings {
  on: boolean;
  /** 0 to 1 */
  volume: number;
}
export const soundKey = 'bm-sounds';
export const defaultSounds: SoundSettings = { on: true, volume: 0.4 };

export type Sound = 'tap' | 'open' | 'success' | 'error' | 'vote' | 'roll' | 'notice';

/** [frequency Hz, start s, length s, loudness, wave] */
type Note = [number, number, number, number, OscillatorType];
export const notes: Record<Sound, Note[]> = {
  tap: [[520, 0, 0.045, 0.16, 'triangle']],
  open: [
    [330, 0, 0.09, 0.14, 'sine'],
    [495, 0.04, 0.12, 0.14, 'sine'],
  ],
  vote: [
    [587, 0, 0.07, 0.2, 'triangle'],
    [880, 0.05, 0.12, 0.2, 'triangle'],
  ],
  success: [
    [392, 0, 0.12, 0.22, 'sine'],
    [587, 0.08, 0.14, 0.22, 'sine'],
    [784, 0.16, 0.32, 0.22, 'sine'],
  ],
  error: [
    [220, 0, 0.14, 0.24, 'triangle'],
    [165, 0.11, 0.22, 0.24, 'triangle'],
  ],
  notice: [
    [659, 0, 0.1, 0.16, 'sine'],
    [988, 0.09, 0.26, 0.16, 'sine'],
  ],
  roll: [
    [294, 0, 0.05, 0.16, 'square'],
    [370, 0.07, 0.05, 0.16, 'square'],
    [440, 0.14, 0.05, 0.16, 'square'],
    [587, 0.21, 0.22, 0.2, 'triangle'],
  ],
};

export function readSounds(): SoundSettings {
  try {
    const s = JSON.parse(localStorage.getItem(soundKey) ?? 'null') as Partial<SoundSettings> | null;
    return {
      on: s?.on ?? defaultSounds.on,
      volume: Math.min(1, Math.max(0, s?.volume ?? defaultSounds.volume)),
    };
  } catch {
    return defaultSounds;
  }
}

let context: AudioContext | undefined;
let lastPlayed = 0;

export function play(sound: Sound) {
  const { on, volume } = readSounds();
  // Close together, only the first of several sounds is heard
  const now = Date.now();
  if (!on || !volume || now - lastPlayed < 40 || !('AudioContext' in window)) {
    return;
  }
  lastPlayed = now;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') {
      context.resume().catch(() => undefined);
    }
    for (const [frequency, start, length, loudness, wave] of notes[sound]) {
      const at = context.currentTime + start;
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = wave;
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(loudness * volume, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      tone.connect(gain).connect(context.destination);
      tone.start(at);
      tone.stop(at + length + 0.02);
    }
  } catch {
    // Sound is a nicety. The site works the same without it.
  }
}

/** Which sound a click should make, if any. An element can name its own with data-sound. */
export function soundFor(target: Element | null): Sound | undefined {
  const control = target?.closest(
    'button, a[href], [role="button"], [role="menuitem"], .dim-button',
  );
  if (!control || control.matches(':disabled, [aria-disabled="true"]')) {
    return undefined;
  }
  const named = control.getAttribute('data-sound');
  if (named === 'none') {
    return undefined;
  }
  if (named && named in notes) {
    return named as Sound;
  }
  return control.hasAttribute('aria-haspopup') ? 'open' : 'tap';
}
