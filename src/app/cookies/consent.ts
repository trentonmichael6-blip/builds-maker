import { useLocalSetting } from 'app/utils/local-setting';

/**
 * Everything optional: things that save data or load from outside, and that the site works without.
 * None of it may load before `useConsent` says yes. Something added here has no answer yet, so it
 * stays off and people are asked, whatever they said about the others.
 *
 * YouTube asks on each video. Anything more needs a banner. AGENTS.md says how.
 */
export type Optional = 'youtube';

export const consentKey = 'bm-consent';
const MONTHS = 6;

interface Answer {
  yes: boolean;
  /** When they said it */
  at: number;
}

/** What they said about one thing, or undefined when they haven't, or it was over 6 months ago. */
export function answerFor(saved: unknown, name: Optional, now = Date.now()): Answer | undefined {
  const answer = (saved as Partial<Record<Optional, Partial<Answer>>> | null)?.[name];
  if (typeof answer?.yes !== 'boolean' || typeof answer.at !== 'number' || answer.at > now) {
    return undefined;
  }
  const until = new Date(answer.at);
  until.setMonth(until.getMonth() + MONTHS);
  // An unreadable date compares as false, so it counts as no answer
  return now < until.getTime() ? { yes: answer.yes, at: answer.at } : undefined;
}

export function useConsent(name: Optional) {
  const [saved, setSaved] = useLocalSetting<unknown>(consentKey, null);
  const answer = answerFor(saved, name);
  return {
    allowed: answer?.yes === true,
    /** Things allowed just once stop when someone turns this off after that */
    offSince: answer?.yes === false ? answer.at : 0,
    answer: (yes: boolean) =>
      setSaved({
        ...(typeof saved === 'object' && saved),
        [name]: { yes, at: Date.now() },
      }),
  };
}
