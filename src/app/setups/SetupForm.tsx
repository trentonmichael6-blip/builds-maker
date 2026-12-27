/* eslint css-modules/no-unused-class: off -- the setups pages share one stylesheet */
import { complain } from 'app/community/VoteBox';
import { listSetups, saveSetup, useSession } from 'app/community/client';
import Form, { Send } from 'app/forms/Form';
import { useKept } from 'app/forms/kept';
import { showNotification } from 'app/notifications/notifications';
import { useEffect, useState } from 'react';
import * as styles from './Setups.m.scss';
import { Setup, aims, inputs, models, platforms, videoFor } from './options';

type Words = Record<string, string>;
const noVideo: Words = {};
const blank: Words = { platform: 'PC', input: 'Mouse and keyboard', aim: '' };

function toForm(s: Setup): { form: Words; video: Words } {
  const { video, author: _a, ...rest } = s;
  return {
    form: Object.fromEntries(
      Object.entries(rest)
        .filter(([, v]) => typeof v === 'string' || typeof v === 'number')
        .map(([k, v]) => [k, String(v)]),
    ),
    video,
  };
}

/** Add or change your setup for a platform. Only platform and input are required. */
export default function SetupForm({ onSaved }: { onSaved: () => void }) {
  const session = useSession();
  const [saved, setSaved] = useState<Setup[]>([]);
  const [{ form, video }, setWords, clear] = useKept('setup', { form: blank, video: noVideo });
  const [untouched] = useState(form === blank || JSON.stringify(form) === JSON.stringify(blank));
  const setForm = (next: Words) => setWords((w) => ({ ...w, form: next }));
  const setVideo = (next: Words) => setWords((w) => ({ ...w, video: next }));
  const signedIn = Boolean(session);

  // Start from what they posted before
  useEffect(() => {
    if (!signedIn) {
      return;
    }
    listSetups({ mine: '1' })
      .then((mine) => {
        setSaved(mine);
        // Unless they were in the middle of changing it
        if (mine[0] && untouched) {
          setWords(toForm(mine[0]));
        }
      })
      .catch(complain);
  }, [signedIn, untouched, setWords]);

  const set = (key: string) => (e: { target: { value: string } }) =>
    setForm({ ...form, [key]: e.target.value });
  const setPlatform = (platform: string) => {
    const old = saved.find((s) => s.platform === platform);
    const f = old && toForm(old);
    setWords(
      f ?? {
        form: { ...blank, platform, input: platform === 'PC' ? inputs[0] : inputs[1] },
        video: {},
      },
    );
  };
  const pc = form.platform === 'PC';
  const mouse = form.input === inputs[0];

  const field = (key: string, label: string, props: React.ComponentProps<'input'> = {}) => (
    <label>
      <span>{label}</span>
      <input name={key} value={form[key] ?? ''} onChange={set(key)} maxLength={50} {...props} />
    </label>
  );
  const number = (key: string, label: string, min: number, max: number, step = 1) =>
    field(key, label, { type: 'number', inputMode: 'decimal', min, max, step });
  const choose = (key: string, label: string, choices: readonly string[], empty = 'Not set') => (
    <label>
      <span>{label}</span>
      <select value={form[key] ?? ''} onChange={set(key)}>
        <option value="">{empty}</option>
        {choices.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
    </label>
  );

  return (
    <Form
      className={styles.form}
      onSend={async () => {
        await saveSetup({ ...form, video });
        clear();
        showNotification({
          type: 'success',
          title: 'Your setup is posted',
          body: 'Everyone can see it in the list. Come back here to change it.',
        });
        onSaved();
      }}
    >
      <p>
        Fill in what you know and leave the rest. You can have one setup per platform, and your
        Bungie name shows on it.
      </p>
      <div className={styles.formGrid}>
        <label>
          <span>Platform</span>
          <select value={form.platform} onChange={(e) => setPlatform(e.target.value)}>
            {platforms.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          <span>You play with</span>
          <select value={form.input} onChange={set('input')}>
            {inputs.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        {mouse && choose('aim', 'Aim style', aims)}
      </div>
      <h2>System</h2>
      <div className={styles.formGrid}>
        {pc ? (
          <>
            {field('gpu', 'Graphics card', { placeholder: 'RTX 4070' })}
            {field('cpu', 'Processor', { placeholder: 'Ryzen 7 7800X3D' })}
            {number('ram', 'RAM (GB)', 2, 512)}
          </>
        ) : (
          choose('model', 'Console', models[form.platform])
        )}
        {field('resolution', 'Resolution', { placeholder: '2560x1440', maxLength: 20 })}
        {number('hz', 'Screen refresh rate (Hz)', 30, 1000)}
        {number('fpsPvp', 'FPS in Crucible', 10, 1000)}
        {number('fpsPve', 'FPS in PvE', 10, 1000)}
      </div>
      <h2>Aim</h2>
      <div className={styles.formGrid}>
        {field('device', mouse ? 'Mouse' : 'Controller', { maxLength: 60 })}
        {mouse && field('pad', 'Mouse pad', { maxLength: 60 })}
        {mouse && number('dpi', 'DPI', 50, 64000)}
        {number('sens', 'Look sensitivity', 1, 100)}
        {number('ads', 'ADS sensitivity modifier', 0.1, 3, 0.01)}
      </div>
      <h2>Video settings</h2>
      <div className={styles.formGrid}>
        {number('fov', 'Field of view', 55, 105)}
        {pc && number('renderRes', 'Render resolution (%)', 25, 200)}
        {videoFor(form.platform).map((o) => (
          <label key={o.key}>
            <span>{o.name}</span>
            <select
              value={video[o.key] ?? ''}
              onChange={(e) => setVideo({ ...video, [o.key]: e.target.value })}
            >
              <option value="">Not set</option>
              {o.choices.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <label>
        <span>Anything else</span>
        <textarea
          name="notes"
          rows={3}
          maxLength={600}
          placeholder="What made the biggest difference for you?"
          value={form.notes ?? ''}
          onChange={set('notes')}
        />
      </label>
      <div>
        <Send className={styles.primary} busy="Posting…">
          Post my setup
        </Send>
      </div>
    </Form>
  );
}
