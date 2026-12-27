export type Box = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const number = (n: string) => Number(n).toLocaleString();

/** What is wrong with one box, in plain words, or an empty string. */
export function problemWith(box: Box): string {
  if (box.disabled || !box.willValidate) {
    return '';
  }
  const v = box.validity;
  if (v.badInput) {
    return 'Use a number here.';
  }
  if (box.required && !box.value.trim()) {
    return box.dataset.missing ?? 'Fill this in.';
  }
  if (!(box instanceof HTMLInputElement)) {
    return '';
  }
  if (v.typeMismatch && box.type === 'url') {
    return 'Paste the whole link. It starts with https://.';
  }
  if (box.type === 'url' && /^\s*http:/i.test(box.value)) {
    return 'The link has to start with https://, not http://.';
  }
  if (v.rangeUnderflow || v.rangeOverflow) {
    return box.min && box.max
      ? `Use a number from ${number(box.min)} to ${number(box.max)}.`
      : box.min
        ? `Use ${number(box.min)} or more.`
        : `Use ${number(box.max)} or less.`;
  }
  if (v.stepMismatch) {
    return box.step && box.step !== '1' ? `Use steps of ${box.step}.` : 'Use a whole number.';
  }
  return '';
}
