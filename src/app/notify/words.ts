import { ordinal } from 'app/challenge/places';
import { Note } from './client';

const names = (n: Note) => {
  const [a, b] = n.people.map((p) => p.name);
  if (!a) {
    return 'Someone';
  }
  if (n.names === 1) {
    return a;
  }
  if (n.names === 2) {
    return `${a} and ${b}`;
  }
  return `${a}, ${b} and ${n.names - 2} other${n.names === 3 ? '' : 's'}`;
};

/** One line for a notification. Upvotes never name anyone. */
export function sentence(n: Note) {
  const build = n.build?.title ?? 'your build';
  const challenge = n.challenge?.title ?? 'the weekly challenge';
  switch (n.kind) {
    case 'comment':
      return `${names(n)} left ${n.count === 1 ? 'a comment' : `${n.count} comments`} on ${build}`;
    case 'reply':
      return `${names(n)} replied to you on ${build}`;
    case 'follow':
      return `${names(n)} followed you`;
    case 'post':
      return `${names(n)} posted ${build}`;
    case 'votes':
      return `${build} reached ${n.n.toLocaleString()} upvotes`;
    case 'featured':
      return `${build} was featured on the Builds page`;
    case 'won':
      return `You placed ${ordinal(n.n)} in ${challenge} with ${build}`;
    case 'tested':
      return `${build} was tested in the video for ${challenge}`;
    case 'idea':
      return `${names(n)} ${n.what === 'filmed' ? 'filmed' : 'picked'} your idea: ${n.idea?.title ?? 'a build'}`;
    case 'badge': {
      const got = n.badges ?? [];
      return got.length > 1
        ? `You earned ${got.length} badges: ${new Intl.ListFormat('en').format(got)}`
        : `You earned a badge: ${got[0] ?? 'see which one'}`;
    }
    case 'remix':
      return `${names(n)} remixed your build into ${build}`;
    case 'challenge':
      return {
        start: `New weekly challenge: ${challenge}`,
        ending: `Last day to enter ${challenge}`,
        results: `${challenge} is over. See the top 5.`,
      }[n.what === 'ending' || n.what === 'results' ? n.what : 'start'];
  }
}

/** Where a notification leads, from inside the signed-in pages. */
export function target(n: Note) {
  if (n.kind === 'challenge' || n.kind === 'won' || n.kind === 'tested') {
    const done = n.kind !== 'challenge' || n.what === 'results';
    return done && n.challenge ? `../challenge/${n.challenge.id}` : '../challenge';
  }
  if (n.kind === 'follow') {
    return `../creators/${n.people[0]?.id ?? ''}`;
  }
  if (n.kind === 'badge') {
    return '../badges';
  }
  if (n.kind === 'idea') {
    return n.idea ? `../ideas?idea=${n.idea.id}` : '../ideas';
  }
  return `../builds/${n.build?.id ?? ''}`;
}

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];
export function ago(at: number, now = Date.now()) {
  const gone = Math.max(0, now - at);
  const unit = units.find(([, ms]) => gone >= ms);
  return unit
    ? new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(
        -Math.floor(gone / unit[1]),
        unit[0],
      )
    : 'just now';
}
