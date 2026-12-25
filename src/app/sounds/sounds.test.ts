import { notes, readSounds, soundFor, soundKey } from './sounds';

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
