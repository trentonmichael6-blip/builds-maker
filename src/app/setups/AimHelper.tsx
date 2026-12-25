/* eslint css-modules/no-unused-class: off -- the setups pages share one stylesheet */
import { useLocalSetting } from 'app/utils/local-setting';
import * as styles from './Setups.m.scss';
import { controllerTips, ranges, sensRange, tips, turnDistance, verdict } from './aim';
import { AimStyle, aims, inputs } from './options';

const start = { input: 'Mouse and keyboard', style: 'Wrist' as AimStyle, dpi: '800', sens: '6' };

/** Turns DPI and sensitivity into a real distance, and says if it suits how you aim. */
export default function AimHelper() {
  const [a, setA] = useLocalSetting('bm-aim', start);
  const dpi = Number(a.dpi);
  const sens = Number(a.sens);
  const ok = dpi >= 50 && dpi <= 64_000 && sens >= 1 && sens <= 100;
  const cm = ok ? turnDistance(dpi, sens) : 0;
  const [near, far] = ranges[a.style];
  const suggested = dpi >= 50 ? sensRange(dpi, a.style) : undefined;
  const mouse = a.input !== 'Controller';
  const who = { Wrist: 'wrist', Arm: 'arm', Both: 'wrist and arm' }[a.style];
  const answer = ok && verdict(cm, a.style);

  return (
    <section className={styles.aim}>
      <div className={styles.formGrid}>
        <label>
          <span>You play with</span>
          <select value={a.input} onChange={(e) => setA({ ...a, input: e.target.value })}>
            {inputs.map((i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        </label>
        {mouse && (
          <>
            <label>
              <span>You aim with your</span>
              <select
                value={a.style}
                onChange={(e) => setA({ ...a, style: e.target.value as AimStyle })}
              >
                {aims.map((s) => (
                  <option key={s} value={s}>
                    {s === 'Both' ? 'Wrist and arm' : s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Mouse DPI</span>
              <input
                type="number"
                min={50}
                max={64000}
                value={a.dpi}
                onChange={(e) => setA({ ...a, dpi: e.target.value })}
              />
            </label>
            <label>
              <span>Destiny look sensitivity</span>
              <input
                type="number"
                min={1}
                max={100}
                value={a.sens}
                onChange={(e) => setA({ ...a, sens: e.target.value })}
              />
            </label>
          </>
        )}
      </div>
      {mouse && ok && (
        <div className={styles.result} role="status">
          <strong>{cm.toFixed(1)} cm</strong>
          <div>
            <p>is how far your mouse moves for a full turn.</p>
            <p>
              {answer === 'fits'
                ? `That fits a ${who} player.`
                : answer === 'fast'
                  ? `That is fast for a ${who} player.`
                  : `That is slow for a ${who} player.`}{' '}
              A common starting range is {near} to {far} cm
              {suggested
                ? `, which is ${
                    suggested[0] === suggested[1]
                      ? `sensitivity ${suggested[0]}`
                      : `sensitivity ${suggested[0]} to ${suggested[1]}`
                  } at ${dpi} DPI.`
                : `. At ${dpi} DPI no sensitivity lands there, so change your DPI first.`}
            </p>
          </div>
        </div>
      )}
      <h2>Things to look into</h2>
      <ul>
        {(mouse ? tips[a.style] : controllerTips).map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <p className={styles.dim}>
        These are starting points, not rules. If something already feels good, keep it. The distance
        is for hip fire. Aiming down sights changes with the gun&apos;s zoom.
      </p>
    </section>
  );
}
