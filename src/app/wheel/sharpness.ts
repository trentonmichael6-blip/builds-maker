/**
 * Keeps the wheel smooth on devices that can't keep up, by drawing it a little softer. Some
 * browsers only show so many frames whatever the page does. Softer doesn't help there, so then it
 * goes back to full sharpness and stays.
 */
const SLOW = 27;
const LOOK = 24;
const STEP = 0.72;
const LEAST = 0.5;

export class Sharpness {
  value = 1;
  private frames: number[] = [];
  /** Time per frame before the last step down */
  private before?: number;
  private settled = false;

  /** Call with the time each frame took. True when the value changed. */
  frame(ms: number): boolean {
    if (this.settled || ms <= 0) {
      return false;
    }
    this.frames.push(ms);
    if (this.frames.length < LOOK) {
      return false;
    }
    const middle = this.frames.toSorted((a, b) => a - b)[LOOK / 2];
    this.frames = [];
    if (this.before !== undefined && middle > this.before * 0.85) {
      this.settled = true;
      this.value = 1;
      return true;
    }
    this.before = undefined;
    if (middle > SLOW && this.value > LEAST) {
      this.before = middle;
      this.value *= STEP;
      return true;
    }
    return false;
  }
}
