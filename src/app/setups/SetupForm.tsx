/* eslint css-modules/no-unused-class: off -- the setups pages share one stylesheet */
import { complain } from 'app/community/VoteBox';
import { listSetups, saveSetup, useSession } from 'app/community/client';
import { showNotification } from 'app/notifications/notifications';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import * as styles from './Setups.m.scss';
import { Setup, aims, inputs, models, platforms, videoFor } from './options';

type Form = Record<string, string>;
const blank: Form = { platform: 'PC', input: 'Mouse and keyboard', aim: '' };

function toForm(s: Setup): { form: Form; video: Record<string, string> } {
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
  const [form, setForm] = useState<Form>(blank);
  const [video, setVideo] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const signedIn = Boolean(session);

  // Start from what they posted before
  useEffect(() => {
    if (!signedIn) {
      return;
    }
    listSetups({ mine: '1' })
      .then((mine) => {
        setSaved(mine);
        if (mine[0]) {
          const f = toForm(mine[0]);
          setForm(f.form);
          setVideo(f.video);
        }
      })
      .catch(complain);
  }, [signedIn]);

  const set = (key: string) => (e: { target: { value: string } }) =>
    setForm({ ...form, [key]: e.target.value });
  const setPlatform = (platform: string) => {
    const old = saved.find((s) => s.platform === platform);
    const f = old && toForm(old);
    setForm(f?.form ?? { ...blank, platform, input: platform === 'PC' ? inputs[0] : inputs[1] });
    setVideo(f?.video ?? {});
  };
  const pc = form.platform === 'PC';
  const mouse = form.input === inputs[0];

  const field = (key: string, label: string, props: React.ComponentProps<'input'> = {}) => (
    <label>
      <span>{label}</span>
      <input value={form[key] ?? ''} onChange={set(key)} maxLength={50} {...props} />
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
    <form
      className={styles.form}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await saveSetup({ ...form, video });
          showNotification({ type: 'success', title: 'Your setup is posted' });
          onSaved();
        } catch (err) {
          complain(err);
        } finally {
          setBusy(false);
        }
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
          rows={3}
          maxLength={600}
          placeholder="What made the biggest difference for you?"
          value={form.notes ?? ''}
          onChange={set('notes')}
        />
      </label>
      <div>
        <button type="submit" disabled={busy} className={clsx('dim-button', styles.primary)}>
          Post my setup
        </button>
      </div>
    </form>
  );
}
