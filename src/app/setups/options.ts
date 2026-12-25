export const platforms = ['PC', 'PlayStation', 'Xbox'] as const;
export const inputs = ['Mouse and keyboard', 'Controller'] as const;
export const aims = ['Wrist', 'Arm', 'Both'] as const;
export type Platform = (typeof platforms)[number];
export type AimStyle = (typeof aims)[number];

export interface Setup {
  id: string;
  platform: Platform;
  input: (typeof inputs)[number];
  aim?: AimStyle;
  cpu?: string;
  gpu?: string;
  ram?: number;
  /** Which console */
  model?: string;
  resolution?: string;
  hz?: number;
  fpsPvp?: number;
  fpsPve?: number;
  fov?: number;
  renderRes?: number;
  /** Mouse or controller */
  device?: string;
  pad?: string;
  dpi?: number;
  sens?: number;
  ads?: number;
  video: Record<string, string>;
  notes?: string;
  updated: number;
  helpful: number;
  myHelpful: boolean;
  mine: boolean;
  hidden: boolean;
  author: { id: string; name: string };
}

const onOff = ['Off', 'On'];
const five = ['Lowest', 'Low', 'Medium', 'High', 'Highest'];
const three = ['Low', 'Medium', 'High'];

/** The game's own video options, in menu order. */
export const videoOptions: {
  key: string;
  name: string;
  choices: string[];
  /** Consoles only have a few of these */
  console?: boolean;
  pc?: false;
}[] = [
  {
    key: 'window',
    name: 'Window mode',
    choices: ['Fullscreen', 'Windowed Fullscreen', 'Windowed'],
  },
  { key: 'vsync', name: 'Vsync', choices: onOff },
  { key: 'antialiasing', name: 'Anti-aliasing', choices: ['Off', 'FXAA', 'SMAA'] },
  { key: 'ssao', name: 'Ambient occlusion', choices: ['Off', 'HDAO', '3D'] },
  { key: 'anisotropy', name: 'Texture anisotropy', choices: ['Off', '2x', '4x', '8x', '16x'] },
  { key: 'texture', name: 'Texture quality', choices: five },
  { key: 'shadow', name: 'Shadow quality', choices: five },
  { key: 'dof', name: 'Depth of field', choices: ['Off', 'Low', 'High', 'Highest'] },
  { key: 'environment', name: 'Environment detail distance', choices: three },
  { key: 'character', name: 'Character detail distance', choices: three },
  { key: 'foliage', name: 'Foliage detail distance', choices: three },
  { key: 'foliageShadows', name: 'Foliage shadows distance', choices: three },
  { key: 'lightShafts', name: 'Light shafts', choices: ['Medium', 'High'] },
  { key: 'windImpulse', name: 'Wind impulse', choices: onOff },
  { key: 'crucible120', name: '120Hz Crucible', choices: onOff, console: true, pc: false },
  { key: 'motionBlur', name: 'Motion blur', choices: onOff, console: true },
  { key: 'hdr', name: 'HDR', choices: onOff, console: true },
  { key: 'chromatic', name: 'Chromatic aberration', choices: onOff, console: true },
  { key: 'filmGrain', name: 'Film grain', choices: onOff, console: true },
];
export const videoFor = (platform: string) =>
  videoOptions.filter((o) => (platform === 'PC' ? o.pc !== false : o.console));

export const models: Record<string, string[]> = {
  PlayStation: ['PS5', 'PS5 Pro', 'PS4', 'PS4 Pro'],
  Xbox: ['Xbox Series X', 'Xbox Series S', 'Xbox One X', 'Xbox One'],
};

/** What most of these setups picked, with how many of them. Needs a few to mean anything. */
export function mostPicked(setups: readonly Setup[], platform: string) {
  if (setups.length < 3) {
    return [];
  }
  return videoFor(platform).flatMap(({ key, name }) => {
    const counts = new Map<string, number>();
    for (const s of setups) {
      if (s.video[key]) {
        counts.set(s.video[key], (counts.get(s.video[key]) ?? 0) + 1);
      }
    }
    const answered = [...counts.values()].reduce((a, b) => a + b, 0);
    const [choice, n] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
    return choice && answered >= 3 ? [{ name, choice, n: n, answered }] : [];
  });
}
