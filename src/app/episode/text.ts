import { twistText } from 'app/challenge/rules';
import { type TestedBuild, type TestedWeek } from 'app/tested/client';

/** YouTube's own limits. */
export const maxTitle = 100;
export const maxDescription = 5000;
const maxIdea = 69;

/** YouTube refuses text with < or > in it. */
export const clean = (s: string) => s.replace(/[<>]/g, '');
const line = (s: string) => clean(s).replace(/\s+/g, ' ').trim();

/** "1:05" or "1:02:03" */
export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  const [h, m] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)];
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** Reads "m:ss", "h:mm:ss" or plain seconds. Undefined when it isn't a time. */
export function readClock(text: string) {
  const m = /^(?:(?:(\d{1,2}):)?(\d{1,3}):)?(\d{1,2})$/.exec(text.trim());
  if (!m) {
    return undefined;
  }
  const [h, min, s] = [m[1], m[2], m[3]].map((x) => Number(x ?? 0));
  // 1:75 is a typo, and so is 1:75:00
  return (m[2] && s > 59) || (m[1] && min > 59) ? undefined : h * 3600 + min * 60 + s;
}

/** The exotic of the week, or both when there are two. */
export const exoticOf = (week: TestedWeek) =>
  line(week.challenge.items.map((i) => i.name).join(' and ')) || line(week.challenge.title);

/** Cut a name between letters, so an emoji never ends up in half. */
function short(s: string, max: number) {
  if (s.length <= max) {
    return s;
  }
  let out = '';
  for (const { segment } of new Intl.Segmenter('en').segment(s)) {
    if (out.length + segment.length > max - 1) {
      break;
    }
    out += segment;
  }
  return `${out.trimEnd()}…`;
}

/** Up to three titles that say only what is true of this week. */
export function titleIdeas(week: TestedWeek): string[] {
  const n = week.builds.length;
  if (!n) {
    return [];
  }
  const exotic = exoticOf(week);
  const voted = week.builds.every((b) => !b.pick);
  const scores = week.builds.map((b) => b.score);
  const best = scores.every((s) => s !== null) ? Math.max(...scores) : undefined;
  const make = (before: string, after: string) =>
    `${before}${short(exotic, maxIdea - before.length - after.length)}${after}`;
  return n === 1
    ? [
        make('I Tested Your ', ' Build'),
        make('Is This the ', ' Build to Run?'),
        best === undefined
          ? make('One ', ' Build, Put to the Test')
          : make('This ', ` Build Scored ${best} out of 10`),
      ]
    : [
        voted ? make(`I Tested Your Top ${n} `, ' Builds') : make(`I Tested ${n} `, ' Builds'),
        make('Which ', ' Build Is Best?'),
        best === undefined
          ? make(`${n} `, ' Builds, Put to the Test')
          : make('The Best ', ` Build Scored ${best} out of 10`),
      ];
}

const buildName = (b: TestedBuild) => line(`${b.build.title} ${b.build.version}`);

export interface Places {
  /** This site's address, with the last slash */
  site: string;
  /** The week's short link, if there is one */
  slug?: string;
  /** The owner doesn't need to thank himself */
  owner?: string;
}

export function description(week: TestedWeek, { site, slug }: Places): string {
  const { challenge, builds } = week;
  const exotic = exoticOf(week);
  const n = builds.length;
  const voted = builds.filter((b) => !b.pick).length;
  const intro = !n
    ? `This week's exotic is ${exotic}.`
    : voted === n
      ? n === 1
        ? `You voted for a ${exotic} build, and I tested it.`
        : `You voted for the best ${exotic} builds, and I tested the top ${n}.`
      : voted
        ? `I tested ${n} ${exotic} builds: the ${voted === 1 ? 'one' : voted} you voted for, and ${n - voted === 1 ? 'one' : n - voted} I picked.`
        : `I picked ${n === 1 ? 'a' : n} ${exotic} build${n === 1 ? '' : 's'} and tested ${n === 1 ? 'it' : 'them'}.`;
  const rules = [...challenge.twists.map((t) => line(twistText(t))), line(challenge.rules)].filter(
    Boolean,
  );
  return [
    intro,
    [`Exotic: ${exotic}`, ...(rules.length ? [`Rules: ${rules.join('. ')}`] : [])].join('\n'),
    ...(n
      ? [
          [
            'THE BUILDS',
            ...builds.map(
              (b) =>
                `${b.pick ? 'My pick' : `#${b.place}`}: ${buildName(b)} by ${line(b.author.name)}\n${site}builds/${b.build.id}`,
            ),
          ].join('\n'),
        ]
      : []),
    `Scores and results:\n${site}${slug ?? `challenge/${challenge.id}`}`,
    `Want your build in the next video? Post it and enter here:\n${site}challenge`,
  ].join('\n\n');
}

/** Who made the builds, each person once. */
export function credits(week: TestedWeek, { owner }: Places): string {
  const people = new Map(
    week.builds.filter((b) => b.author.id !== owner).map((b) => [b.author.id, line(b.author.name)]),
  );
  const names = [...people.values()];
  const voted = week.builds.some((b) => !b.pick);
  return names.length
    ? `Builds by ${names.join(', ')}.${voted ? ' Thanks to everyone who voted.' : ''}`
    : '';
}

/** In video order, with an intro first. Builds without a time are left out. */
export function chapters(week: TestedWeek): string {
  const timed = week.builds
    .filter((b) => b.start !== null)
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  if (!timed.length) {
    return '';
  }
  return [
    ...(timed[0].start ? ['0:00 Intro'] : []),
    ...timed.map((b) => `${clock(b.start ?? 0)} ${buildName(b)} by ${line(b.author.name)}`),
  ].join('\n');
}

/** What would stop YouTube from showing these chapters. Works on text he changed by hand too. */
export function chapterProblems(text: string): string[] {
  const rows = text
    .split('\n')
    .map((l) => /^\s*((?:\d+:)?\d+:\d\d)\s+(.*)/.exec(l))
    .filter((m) => m !== null)
    .map((m) => ({ at: readClock(m[1]) ?? 0, name: m[2].trim() }));
  if (!rows.length) {
    return ['There are no chapters yet. Add the times below.'];
  }
  const problems: string[] = [];
  if (rows[0].at !== 0) {
    problems.push('The first chapter has to start at 0:00.');
  }
  if (rows.length < 3) {
    problems.push(`YouTube needs at least 3 chapters. This has ${rows.length}.`);
  }
  for (const [i, r] of rows.entries()) {
    const before = rows[i - 1];
    if (before && r.at < before.at) {
      problems.push(`${r.name} is out of order. Times have to go up.`);
    } else if (before && r.at - before.at < 10) {
      problems.push(
        `${before.name} is only ${r.at - before.at} seconds long. Each chapter needs at least 10.`,
      );
    }
  }
  return problems;
}

/** The whole text for the description box. */
export const wholeText = (blocks: string[]) =>
  blocks
    .map((b) => clean(b).trim())
    .filter(Boolean)
    .join('\n\n');
