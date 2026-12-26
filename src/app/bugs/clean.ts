// The server does the same again before it saves a report: server/src/bugs.js. The test compares
// the two, so change both.

/** Takes out what could say who someone is. */
export const cleanText = (text: string) =>
  text
    .replace(/[\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '')
    .replace(/(https?:\/\/[^\s?#]+)[?#]\S*/gi, '$1')
    .replace(/\/\d{5,}\/d[12](?=\/|\b)/g, '')
    .replace(/[^\s@＠<>()]+[@＠][^\s@＠<>()]+\.[^\s@＠<>()]+/g, '[email]')
    .replace(/\b(password|passcode|token|secret)(\s*[:=]\s*)\S+/gi, '$1$2[removed]')
    .replace(/[^\s#]+#\d{3,4}(?!\d)/g, '[name]')
    .replace(/\b(?=[\w-]*\d)[\w-]{20,}(?:\.[\w-]+)*|\b[\w-]{40,}/g, '[code]')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '[address]')
    .replace(/\+?\(?\p{Nd}(?:[\s().-]{0,2}\p{Nd}){6,}/gu, '[number]');

/** A page's address without the account in it, or whatever they typed, cleaned the same way. */
export function cleanPage(typed: string) {
  const path = typed
    .trim()
    .replace(/^https?:\/\/[^/\s]+/i, '')
    .replace(/[?#].*$/s, '')
    .replace(/^\/\d+\/d[12](?=\/|$)/, '')
    // These end in a person or a private key
    .replace(/^(\/(?:creators|overlay))\/.*$/, '$1');
  if (typed.trim() && !path) {
    return '/';
  }
  // Item numbers are fine: /guns/1234567890
  return /^(?:\/(?:[a-z-]{1,24}|\d{1,10}|(?=[a-z]*\d)[a-z\d]{16}))+\/?$/.test(path)
    ? path
    : cleanText(path).slice(0, 200);
}
