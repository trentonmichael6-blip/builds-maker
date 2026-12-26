/**
 * Is this someone's first look at the site? It counts as the first until they come back on another
 * day or sign in. Only this browser knows: the day is kept here and never sent anywhere.
 */
const key = 'bm-first-day';
const back = 'back';

/** Undefined when the browser doesn't let sites save anything. */
function read(name: string) {
  try {
    return localStorage.getItem(name);
  } catch {
    return undefined;
  }
}
function write(value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // They get the first page again next time, and nothing is missing from it
  }
}

export function isFirstVisit(now = new Date()) {
  const today = now.toDateString();
  const saved = read(key);
  if (saved === today) {
    return true;
  }
  // The second one is from signing in here before this was kept
  if (saved || read('dim-last-membership-id')) {
    return false;
  }
  write(today);
  return true;
}

/** They signed in, so they know what this is. */
export const notFirstAnymore = () => {
  if (read(key) !== back) {
    write(back);
  }
};
