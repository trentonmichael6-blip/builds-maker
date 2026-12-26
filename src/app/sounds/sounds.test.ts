import { land, notes, play, readSounds, soundFor, soundKey, tick } from './sounds';

test('bad or missing settings fall back, and volume stays in range', () => {
  localStorage.clear();
  expect(readSounds()).toEqual({ on: true, volume: 0.4 });
  localStorage.setItem(soundKey, '{oops');
  expect(readSounds().volume).toBe(0.4);
  localStorage.setItem(soundKey, '{"on":false,"volume":9}');
  expect(readSounds()).toEqual({ on: false, volume: 1 });
});

test('only real controls make a sound', () => {
  document.body.innerHTML =
    '<p id=a>x</p><button id=b><i id=c></i></button><button id=d disabled></button><button id=e data-sound=roll></button><button id=f data-sound=none></button><button id=g aria-haspopup=menu></button>';
  const s = (id: string) => soundFor(document.getElementById(id));
  expect([s('a'), s('c'), s('d'), s('e'), s('f'), s('g')]).toEqual([
    undefined,
    'tap',
    undefined,
    'roll',
    undefined,
    'open',
  ]);
});

test('sounds are short and quiet', () => {
  for (const [, start, length, loudness] of Object.values(notes).flat()) {
    expect(start + length).toBeLessThan(0.6);
    expect(loudness).toBeLessThan(0.3);
  }
});

test('wheel clicks can be close together, other sounds cannot, and off means off', () => {
  const started: number[] = [];
  const param = {
    value: 0,
    setValueAtTime: () => undefined,
    linearRampToValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
  };
  const node = () => ({
    gain: param,
    frequency: param,
    connect: (next: unknown) => next,
    start: (at = 0) => started.push(at),
    stop: () => undefined,
  });
  const audio = {
    state: 'running',
    currentTime: 1,
    sampleRate: 100,
    createOscillator: node,
    createGain: node,
    createBiquadFilter: node,
    createBufferSource: node,
    createBuffer: (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
  };
  Object.defineProperty(window, 'AudioContext', {
    value: function () {
      return audio;
    },
  });
  const count = (f: () => void) => {
    started.length = 0;
    f();
    return started.length;
  };
  localStorage.clear();
  expect(count(() => play('tap'))).toBe(1);
  expect(count(() => play('tap'))).toBe(0);
  expect(
    count(() => {
      for (const d of [0, 0.01, 0.02]) {
        tick(d, 1);
      }
    }),
  ).toBe(6);
  expect(started).toEqual([1, 1, 1.01, 1.01, 1.02, 1.02]);
  expect(count(land)).toBe(8);
  audio.state = 'interrupted';
  expect(count(() => tick(0, 1))).toBe(0);
  audio.state = 'running';
  localStorage.setItem(soundKey, '{"on":false}');
  expect(
    count(() => {
      tick(0, 1);
      land();
    }),
  ).toBe(0);
});
