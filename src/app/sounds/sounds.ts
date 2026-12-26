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

export type Sound = 'tap' | 'open' | 'success' | 'error' | 'vote' | 'roll' | 'notice' | 'spin';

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
  // The Exotic Wheel being pulled back and let go
  spin: [
    [147, 0, 0.16, 0.2, 'triangle'],
    [196, 0.12, 0.14, 0.18, 'triangle'],
    [294, 0.3, 0.12, 0.2, 'triangle'],
    [392, 0.38, 0.18, 0.18, 'sine'],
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

/** The volume to play at, and somewhere to play it. Undefined when sounds are off. */
function output() {
  const { on, volume } = readSounds();
  if (!on || !volume || !('AudioContext' in window)) {
    return undefined;
  }
  context ??= new AudioContext();
  if (context.state === 'suspended') {
    context.resume().catch(() => undefined);
  }
  return { context, volume };
}

/** One tone that starts after `start` seconds, and slides to another pitch if there is one. */
function tone(
  { context: audio, volume }: { context: AudioContext; volume: number },
  [frequency, start, length, loudness, wave]: Note,
  slideTo?: number,
) {
  const at = audio.currentTime + start;
  const source = audio.createOscillator();
  const gain = audio.createGain();
  source.type = wave;
  source.frequency.setValueAtTime(frequency, at);
  if (slideTo) {
    source.frequency.exponentialRampToValueAtTime(slideTo, at + length * 0.7);
  }
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(loudness * volume, at + Math.min(0.008, length / 4));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(gain).connect(audio.destination);
  source.start(at);
  source.stop(at + length + 0.02);
}

export function play(sound: Sound) {
  // Close together, only the first of several sounds is heard
  const now = Date.now();
  if (now - lastPlayed < 40) {
    return;
  }
  try {
    const out = output();
    if (out) {
      lastPlayed = now;
      for (const note of notes[sound]) {
        tone(out, note);
      }
    }
  } catch {
    // Sound is a nicety. The site works the same without it.
  }
}

/**
 * One click of the Exotic Wheel, `delay` seconds from now. Many can be close together, so these
 * skip the 40 ms rule above. `speed` is 0 for the last slow clicks and 1 for a blur, where they
 * get lighter so they don't add up.
 */
export function tick(delay: number, speed: number) {
  try {
    const out = output();
    // While the browser is still waking sound up, clicks would pile up and all play at once
    if (out?.context.state === 'running') {
      const start = Math.max(0, delay);
      tone(out, [1500 + 500 * speed, start, 0.028, 0.2 - 0.12 * speed, 'triangle'], 700);
      tone(out, [190 + 60 * speed, start, 0.055, 0.26 - 0.17 * speed, 'sine']);
    }
  } catch {
    // As above
  }
}

/** The Exotic Wheel landing: a deep hit with a chord ringing out of it. */
export function land() {
  try {
    const out = output();
    if (!out) {
      return;
    }
    tone(out, [150, 0, 0.7, 0.55, 'sine'], 38);
    tone(out, [90, 0, 0.22, 0.25, 'triangle'], 45);
    const { context: audio, volume } = out;
    // A short burst of noise for the metal
    const noise = audio.createBuffer(1, Math.round(audio.sampleRate * 0.12), audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;
    }
    const hit = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    hit.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.value = 2400;
    gain.gain.value = 0.2 * volume;
    hit.connect(filter).connect(gain).connect(audio.destination);
    hit.start();
    for (const [i, frequency] of [147, 220, 294, 440, 587].entries()) {
      tone(out, [frequency, 0.05 + i * 0.045, 1.9 - i * 0.2, 0.1, i < 3 ? 'triangle' : 'sine']);
    }
  } catch {
    // As above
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
