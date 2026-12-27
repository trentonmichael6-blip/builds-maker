/** Checks a posted PC or console setup. Unknown fields are dropped. */
export const PLATFORMS = ['PC', 'PlayStation', 'Xbox'];
const INPUTS = ['Mouse and keyboard', 'Controller'];
const AIMS = ['Wrist', 'Arm', 'Both'];
const VIDEO = [
  'window',
  'antialiasing',
  'ssao',
  'anisotropy',
  'texture',
  'shadow',
  'dof',
  'environment',
  'character',
  'foliage',
  'foliageShadows',
  'lightShafts',
  'motionBlur',
  'windImpulse',
  'hdr',
  'chromatic',
  'filmGrain',
  'vsync',
  'crucible120',
];
/** key: [lowest, highest, decimals] */
const NUMBERS = {
  ram: [2, 512, 0],
  hz: [30, 1000, 0],
  fpsPvp: [10, 1000, 0],
  fpsPve: [10, 1000, 0],
  fov: [55, 105, 0],
  renderRes: [25, 200, 0],
  dpi: [50, 64_000, 0],
  sens: [1, 100, 0],
  ads: [0.1, 3, 2],
};
const TEXTS = { cpu: 50, gpu: 50, model: 40, device: 60, pad: 60, resolution: 20 };

export function parseSetup(s, text, bad) {
  if (!PLATFORMS.includes(s.platform)) {
    throw bad('Pick PC, PlayStation or Xbox.');
  }
  if (!INPUTS.includes(s.input)) {
    throw bad('Pick mouse and keyboard or controller.');
  }
  const body = { video: {} };
  for (const [k, max] of Object.entries(TEXTS)) {
    const v = text(s[k], max, `The ${k} box`);
    if (v) {
      body[k] = v;
    }
  }
  for (const [k, [low, high, places]] of Object.entries(NUMBERS)) {
    if (s[k] === undefined || s[k] === null || s[k] === '') {
      continue;
    }
    const n = Number(s[k]);
    if (!Number.isFinite(n) || n < low || n > high) {
      throw bad(`The ${k} number has to be between ${low} and ${high}.`, k);
    }
    body[k] = Number(n.toFixed(places));
  }
  for (const k of VIDEO) {
    const v = s.video?.[k];
    if (typeof v === 'string' && /^[\w ]{1,20}$/.test(v)) {
      body.video[k] = v;
    }
  }
  body.notes = text(s.notes, 600, 'The notes');
  return {
    platform: s.platform,
    input: s.input,
    aim: AIMS.includes(s.aim) && s.input === INPUTS[0] ? s.aim : '',
    json: JSON.stringify(body),
    fps: body.fpsPvp ?? body.fpsPve ?? 0,
    search: ['cpu', 'gpu', 'model', 'device', 'resolution']
      .map((k) => body[k] ?? '')
      .join(' ')
      .toLowerCase(),
  };
}

export const setupOut = (r) => ({
  ...JSON.parse(r.body),
  id: r.id,
  platform: r.platform,
  input: r.input,
  aim: r.aim || undefined,
  updated: r.updated,
  helpful: r.helpful,
  hidden: Boolean(r.hidden),
  mine: Boolean(r.mine),
  myHelpful: Boolean(r.my_h),
  author: { id: r.author, name: r.name },
});
