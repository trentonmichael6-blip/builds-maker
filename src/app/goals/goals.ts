/** The pure part of Goals: what counts as progress, how fast it is going, and where to do it. */
export interface Step {
  /** Objective hash */
  id: number;
  text: string;
  now: number;
  goal: number;
}

export interface Goal {
  id: string;
  kind: 'Quest' | 'Bounty' | 'Catalyst';
  name: string;
  icon: string;
  steps: Step[];
  /** Which part of the quest this is */
  part?: string;
  /** The gun a catalyst belongs to */
  weapon?: string;
}

/** What the numbers were when this session started. */
export interface Session {
  start: number;
  /** The last time something was checked, so a new day starts a new session */
  seen: number;
  base: Record<string, number>;
  /** The latest numbers, to notice when something gets finished */
  last: Record<string, number>;
}

const HOUR = 3_600_000;
const GAP = 3 * HOUR;
export const stepKey = (goal: Goal, step: Step) => `${goal.id}|${step.id}`;
export const stepDone = (s: Step) => s.now >= s.goal;
export const goalDone = (g: Goal) => g.steps.every(stepDone);

/** 0 to 1, with every step counting the same. */
export const fraction = (g: Goal) =>
  g.steps.length
    ? g.steps.reduce((n, s) => n + Math.min(1, s.goal ? s.now / s.goal : 1), 0) / g.steps.length
    : 0;

export const newSession = (now: number): Session => ({ start: now, seen: now, base: {}, last: {} });

/** Take in fresh numbers. Returns the updated session and what was finished since the last time. */
export function advance(old: Session | null, goals: Goal[], now: number) {
  const s = old && now - old.seen < GAP ? old : newSession(now);
  const base = { ...s.base };
  const last: Record<string, number> = {};
  const finished: { goal: Goal; step: Step }[] = [];
  for (const goal of goals) {
    for (const step of goal.steps) {
      const key = stepKey(goal, step);
      // A lower number means the quest moved on or was picked up again
      if (base[key] === undefined || step.now < base[key]) {
        base[key] = step.now;
      }
      const before = s.last[key];
      if (before !== undefined && before < step.goal && stepDone(step)) {
        finished.push({ goal, step });
      }
      last[key] = step.now;
    }
  }
  return { session: { ...s, seen: now, base, last: { ...s.last, ...last } }, finished };
}

export const gained = (session: Session | null, goal: Goal, step: Step) =>
  Math.max(0, step.now - (session?.base[stepKey(goal, step)] ?? step.now));

/** Minutes left at this session's speed, or undefined when it is too soon to say. */
export function minutesLeft(session: Session | null, goal: Goal, step: Step, now: number) {
  const n = gained(session, goal, step);
  const minutes = (now - (session?.start ?? now)) / 60_000;
  if (n < 3 || minutes < 5 || stepDone(step)) {
    return undefined;
  }
  const left = Math.ceil((step.goal - step.now) / (n / minutes));
  // Any longer and it isn't what you are working on right now
  return left <= 600 ? left : undefined;
}

export const duration = (minutes: number) =>
  minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;

/** A plain hint for steps that only count in one place. */
export function whereTo(text: string) {
  if (/\bcombatants?\b/i.test(text)) {
    return "Only computer enemies count. This can't be done in Crucible.";
  }
  if (/\bguardians?\b/i.test(text) && /defeat|kill|final blow/i.test(text)) {
    return 'Only other players count. Play Crucible.';
  }
  return undefined;
}

const guns = [
  'Auto Rifle',
  'Bow',
  'Fusion Rifle',
  'Glaive',
  'Grenade Launcher',
  'Hand Cannon',
  'Machine Gun',
  'Pulse Rifle',
  'Rocket Launcher',
  'Scout Rifle',
  'Shotgun',
  'Sidearm',
  'Sniper Rifle',
  'Submachine Gun',
  'Sword',
  'Trace Rifle',
];
/** The kind of gun a goal asks for, to look up builds that use it. */
export const gunIn = (g: Goal) =>
  g.weapon ?? guns.find((n) => g.steps.some((s) => new RegExp(`\\b${n}s?\\b`, 'i').test(s.text)));

/** Unfinished goals, the ones closest to done first. */
export const closest = (goals: Goal[]) =>
  goals.filter((g) => !goalDone(g)).toSorted((a, b) => fraction(b) - fraction(a));
