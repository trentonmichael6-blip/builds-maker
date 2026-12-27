/* eslint css-modules/no-unused-class: off -- the results pages share one stylesheet */
import { ordinal, plural } from 'app/challenge/places';
import { complain } from 'app/community/VoteBox';
import useConfirm from 'app/dim-ui/useConfirm';
import Form from 'app/forms/Form';
import { showNotification } from 'app/notifications/notifications';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import * as styles from './Tested.m.scss';
import { TestedBuild, TestedChange, TestedWeek, saveWeek } from './client';
import { Edits, Field, buildId, changes, counts, typed } from './words';

interface Unsaved {
  video?: string;
  builds: Edits;
}
/** Kept while the site is open, so looking at another page doesn't lose what was typed. */
const kept = new Map<string, Unsaved>();
const nothing: Unsaved = { builds: {} };

const labels = {
  matches: 'Matches',
  wins: 'Wins',
  k: 'Kills',
  d: 'Deaths',
  a: 'Assists',
};

/** Only the site owner sees this: the video, and what testing each build showed. */
export default function Editor({
  week,
  onSaved,
}: {
  week: TestedWeek;
  onSaved: (week: TestedWeek) => void;
}) {
  const { id } = week.challenge;
  const [unsaved, setUnsaved] = useState(() => kept.get(id) ?? nothing);
  const [pick, setPick] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialog, confirm] = useConfirm();

  const change = (next: Unsaved) => {
    kept.set(id, next);
    setUnsaved(next);
    setError('');
  };
  const video = unsaved.video ?? week.video;
  const newVideo = video.trim() !== week.video;
  const edited = changes(week.builds, unsaved.builds);
  const dirty = newVideo || typeof edited === 'string' || edited.length > 0;
  useEffect(() => {
    if (dirty) {
      const ask = (e: BeforeUnloadEvent) => e.preventDefault();
      window.addEventListener('beforeunload', ask);
      return () => window.removeEventListener('beforeunload', ask);
    }
  }, [dirty]);

  const send = async (body: TestedChange) => {
    setBusy(true);
    try {
      onSaved(await saveWeek(id, body));
      return true;
    } catch (e) {
      complain(e);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (typeof edited === 'string') {
      throw Object.assign(new Error(edited), { status: 400 });
    }
    onSaved(await saveWeek(id, { ...(newVideo && { video: video.trim() }), builds: edited }));
    change(nothing);
    showNotification({
      type: 'success',
      title: 'Saved',
      body: video.trim()
        ? 'Everyone can see it now.'
        : 'Only you can see the scores until you add the video link.',
    });
  };
  const add = async () => {
    const build = buildId(pick);
    if (!build) {
      setError("That isn't a link to a build.");
      return;
    }
    if (week.builds.some((b) => b.build.id === build)) {
      setError('That build is in the list already.');
      return;
    }
    if (await send({ builds: [{ build, pick: true }] })) {
      setPick('');
      setError('');
    }
  };
  const remove = async (b: TestedBuild) => {
    if (await confirm(`Take ${b.build.title} out? Its score and notes go too.`)) {
      await send({ builds: [{ build: b.build.id, pick: false }] });
    }
  };
  const type = (b: TestedBuild, values: Partial<Record<Field, string>>) =>
    change({
      ...unsaved,
      builds: { ...unsaved.builds, [b.build.id]: { ...unsaved.builds[b.build.id], ...values } },
    });

  return (
    <section className={styles.editor}>
      {dialog}
      <h2>Your test results</h2>
      <p>Only you see this form. Everyone else sees the scores once there is a video link.</p>
      <Form
        // What is typed while a save runs would be lost when it's done
        inert={busy}
        onSend={async () => {
          setBusy(true);
          try {
            await save();
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className={styles.wide}>
          Link to the video
          <input
            type="url"
            name="video"
            placeholder="https://youtu.be/..."
            maxLength={200}
            value={video}
            onChange={(e) => change({ ...unsaved, video: e.target.value })}
          />
        </label>
        {week.builds.map((b) => {
          const value = (field: Field) => unsaved.builds[b.build.id]?.[field] ?? typed(b, field);
          const input = (field: Field, props: React.InputHTMLAttributes<HTMLInputElement>) => (
            <input
              value={value(field)}
              onChange={(e) => type(b, { [field]: e.target.value })}
              {...props}
            />
          );
          return (
            <fieldset key={b.build.id}>
              <legend>
                {b.pick ? 'Your pick' : ordinal(b.place!)}: {b.build.title}
              </legend>
              <div className={styles.fields}>
                <label>
                  Score, 1 to 10
                  {input('score', { type: 'number', min: 1, max: 10, step: 0.5 })}
                </label>
                <label>
                  Starts at
                  {input('start', { placeholder: '4:05', maxLength: 8 })}
                </label>
                {counts.map((c) => (
                  <label key={c}>
                    {labels[c]}
                    {input(c, { type: 'number', min: 0, max: 99_999, step: 1 })}
                  </label>
                ))}
              </div>
              <label className={styles.wide}>
                Verdict
                {input('verdict', { maxLength: 300, placeholder: 'What you would tell a friend' })}
              </label>
              <div className={styles.row}>
                {b.mine ? (
                  <button
                    type="button"
                    className="dim-button"
                    onClick={() =>
                      type(b, Object.fromEntries(counts.map((c) => [c, String(b.mine![c])])))
                    }
                  >
                    Fill in from my {plural(b.mine.matches, 'match', 'matches')}
                  </button>
                ) : (
                  <span className={styles.dim}>
                    Add your matches on the build&apos;s page to fill the numbers in from them.
                  </span>
                )}
                {b.pick && (
                  <button type="button" className="dim-button" onClick={() => remove(b)}>
                    Take it out
                  </button>
                )}
              </div>
            </fieldset>
          );
        })}
        {week.builds.length < 5 && (
          <div className={styles.row}>
            <label className={styles.wide}>
              Add your own pick
              <input
                placeholder="Link to a build"
                value={pick}
                onChange={(e) => setPick(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    add();
                  }
                }}
              />
            </label>
            <button type="button" className="dim-button" disabled={busy || !pick} onClick={add}>
              Add it
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <div className={clsx(styles.save, dirty && styles.unsaved)}>
          <button
            type="submit"
            className={clsx('dim-button', styles.primary)}
            disabled={busy || !dirty}
          >
            Save
          </button>
          {dirty && <span className={styles.live}>You have unsaved changes.</span>}
        </div>
      </Form>
    </section>
  );
}
