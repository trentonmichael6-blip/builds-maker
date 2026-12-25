import { AimStyle } from './options';

/** Degrees the camera turns per mouse count at sensitivity 1 */
const DEGREES = 0.0066;

/** How far the mouse travels for a full turn, in centimeters. */
export const turnDistance = (dpi: number, sens: number) => (360 / (DEGREES * sens * dpi)) * 2.54;

/** Starting ranges in cm for a full turn. Plenty of good players sit outside them. */
export const ranges: Record<AimStyle, [number, number]> = {
  Wrist: [15, 30],
  Both: [25, 40],
  Arm: [30, 55],
};

/** Whole number sensitivities that land in the range. The game only takes whole numbers. */
export function sensRange(dpi: number, style: AimStyle) {
  const [near, far] = ranges[style];
  const perSens = turnDistance(dpi, 1);
  const low = Math.max(1, Math.ceil(perSens / far));
  const high = Math.min(100, Math.floor(perSens / near));
  return low <= high ? ([low, high] as const) : undefined;
}

export function verdict(cm: number, style: AimStyle) {
  const [near, far] = ranges[style];
  return cm < near ? 'fast' : cm > far ? 'slow' : 'fits';
}

export const tips: Record<AimStyle, string[]> = {
  Wrist: [
    'A light mouse and a pad with some control help, since small moves do all the work.',
    'Turning around is easy, so spend practice time on tracking and small corrections.',
    'If your shots skip past people, drop sensitivity by one step or lower the ADS modifier.',
    'If your wrist gets sore, lower your sensitivity, use more arm and take breaks.',
  ],
  Arm: [
    'Use a big mouse pad and clear the desk, so you never run out of room mid-fight.',
    'Slower aim is steadier at range, which suits scouts, pulses and snipers.',
    'If you can not turn on someone behind you in one swipe, raise sensitivity by one step.',
    'Keep the small last-moment corrections in your wrist and fingers.',
  ],
  Both: [
    'Use your arm for big turns and your wrist for the last small correction.',
    'Rest your forearm the same way every time, so the switch feels the same.',
    'Test it by turning halfway around and landing on a target. If you overshoot, go slower.',
  ],
};

export const controllerTips = [
  'Raise look sensitivity until you can follow someone sliding past you up close, then stop.',
  'If your aim drifts, raise the deadzone a little. If it feels late, lower it.',
  'Lower the ADS modifier if long-range fights feel shaky.',
  'Change one thing at a time and play a few matches before you change another.',
];
