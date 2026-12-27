import { previewOf } from 'app/community/share-loadout';
import { Build, Mode } from 'app/community/types';
import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import { Filled, autofill } from './autofill';
import { readGear } from './read-gear';
import { Source } from './source';

const texts = {
  title: '',
  version: '1.0',
  mode: 'Any' as Mode,
  tags: '',
  summary: '',
  howTo: '',
  why: '',
  strengths: '',
  weaknesses: '',
  swaps: '',
  video: '',
};
export type FieldKey = keyof typeof texts;
export interface Form extends Record<Exclude<FieldKey, 'mode'>, string> {
  mode: Mode;
  source?: Source;
  wishlistId: string;
  /** Fields that were filled in and nobody has changed yet */
  auto: (keyof Filled)[];
  /** They read the filled-in how to play and kept it */
  confirmed: boolean;
}
export const blankForm: Form = { ...texts, wishlistId: '', auto: [], confirmed: false };

/** Put a loadout in the form. Anything already written by hand stays. */
export function fillForm(defs: D2ManifestDefinitions, form: Form, source: Source): Form {
  const filled = autofill(readGear(defs, source.loadout, source.details), source);
  const next: Form = { ...form, source, auto: [], confirmed: false };
  for (const key of Object.keys(filled) as (keyof Filled)[]) {
    if (form.auto.includes(key) || form[key] === blankForm[key]) {
      // One value at a time, so TypeScript can't line the two types up by itself
      Object.assign(next, { [key]: filled[key] });
      if (filled[key] !== '') {
        next.auto.push(key);
      }
    }
  }
  return next;
}

/** Someone changed a field, so it is theirs now. */
export function editField(form: Form, key: FieldKey, value: string): Form {
  return { ...form, [key]: value, auto: form.auto.filter((a) => a !== key) };
}

export function formFrom(b: Build): Form {
  return {
    ...blankForm,
    title: b.title,
    version: b.version,
    mode: b.mode,
    tags: b.tags.join(', '),
    summary: b.summary,
    howTo: b.howTo,
    why: b.why ?? '',
    strengths: b.strengths ?? '',
    weaknesses: b.weaknesses ?? '',
    swaps: b.swaps ?? '',
    video: b.video ?? '',
    auto: b.auto ?? [],
  };
}

/** Did they write anything themselves? */
export const hasOwnWords = (form: Form) =>
  (Object.keys(texts) as FieldKey[]).some(
    (k) => form[k] !== texts[k] && !(form.auto as string[]).includes(k),
  );

/** What still has to be done before this can be posted, by the name of the box. */
export function problemsIn(form: Form): Record<string, string | undefined> {
  const filled = form.auto.includes('howTo') && form.howTo.trim() !== '' && !form.confirmed;
  return {
    title: form.title.trim() ? undefined : 'Give the build a name.',
    howTo: form.howTo.trim() ? undefined : 'Say how to play it.',
    confirmed: filled ? 'Change the words above, or tick this if they are right.' : undefined,
    summary: form.summary.trim() ? undefined : 'Add one line about it.',
  };
}

export type NewBuild = Omit<Build, 'id' | 'created'> & { itemNames: string };

export function makeBuild(
  defs: D2ManifestDefinitions,
  form: Form,
  author: Build['author'],
  original?: Build,
  wishlist?: Source,
): NewBuild {
  const main = form.source ?? original;
  if (!main) {
    throw new Error('Pick the loadout for this build first.');
  }
  const { gear, preview } = previewOf(defs, main.loadout);
  const noWish = form.wishlistId === 'none';
  return {
    title: form.title.trim(),
    version: form.version.trim() || '1.0',
    mode: form.mode,
    classType: main.classType,
    tags: form.tags
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 6),
    summary: form.summary.trim(),
    howTo: form.howTo.trim(),
    why: form.why.trim(),
    strengths: form.strengths.trim(),
    weaknesses: form.weaknesses.trim(),
    swaps: form.swaps.trim(),
    video: form.video.trim(),
    loadout: main.loadout,
    details: main.details,
    wishlist: noWish ? undefined : (wishlist?.loadout ?? original?.wishlist),
    wishlistDetails: noWish ? undefined : (wishlist?.details ?? original?.wishlistDetails),
    gear,
    preview,
    itemNames: gear.join(' '),
    updated: Date.now(),
    // Not part of the form, so it can't be edited away
    ...(original?.remix && { remix: original.remix }),
    author,
    up: 0,
    down: 0,
    fun: 0,
    comments: 0,
    myVote: 0,
    myFun: false,
  };
}

/** A draft remembers which words were filled in, so they still get read before posting. */
export const asDraft = (b: NewBuild, form: Form, id: string, created = Date.now()): Build => ({
  ...b,
  title: b.title || 'Untitled build',
  id,
  created,
  draft: true,
  auto: form.confirmed ? form.auto.filter((a) => a !== 'howTo') : form.auto,
});
