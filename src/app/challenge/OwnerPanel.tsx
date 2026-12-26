/* eslint css-modules/no-unused-class: off -- the challenge pages share one stylesheet */
import { makeBuild } from 'app/build-finder/engine';
import { readPool } from 'app/build-finder/facts';
import { complain } from 'app/community/VoteBox';
import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import useConfirm from 'app/dim-ui/useConfirm';
import {
  allItemsSelector,
  currentStoreSelector,
  unlockedPlugSetItemsSelector,
} from 'app/inventory/selectors';
import { useD2Definitions } from 'app/manifest/selectors';
import { showNotification } from 'app/notifications/notifications';
import { nextWeeklyReset } from 'app/today/today';
import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import * as styles from './Challenge.m.scss';
import Needs from './Needs';
import { Challenge, ChallengeInfo, Plan, dropChallenge, planChallenge } from './client';
import { Choice, WEEK, choicesIn, countdown, fairTwists, twists } from './rules';

const plain = (name: string) => name.replace(/ \((?:Adept|Harrowed|Timelost|Brave)\)$/, '');

/** Every version of an item, so a reissue or an Adept counts too. */
function versions(defs: D2ManifestDefinitions, hash: number) {
  const def = defs.InventoryItem.get(hash);
  const name = plain(def.displayProperties.name);
  const same = Object.values(defs.InventoryItem.getAll())
    .filter((d) => d.itemType === def.itemType && plain(d.displayProperties.name) === name)
    .map((d) => d.hash);
  return { name, hashes: [...new Set([hash, ...same])].slice(0, 20) };
}

const weekName = (at: number) =>
  new Date(at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

/** Only the site owner sees this: spin, choose a twist, name it, pick a week. */
export default function OwnerPanel({
  info,
  onChange,
}: {
  info: ChallengeInfo;
  onChange: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<Challenge>();
  const [making, setMaking] = useState(false);
  const [dialog, confirm] = useConfirm();
  const planned = info.planned ?? [];
  const done = async () => {
    setEditing(undefined);
    setMaking(false);
    showNotification({ type: 'success', title: 'Challenge saved' });
    await onChange();
  };
  const remove = async (c: Challenge) => {
    if (await confirm(`Delete ${c.title}?`)) {
      try {
        await dropChallenge(c.id);
        await onChange();
      } catch (e) {
        complain(e);
      }
    }
  };
  const list = [...(info.current ? [info.current] : []), ...planned];
  return (
    <section className={styles.owner}>
      {dialog}
      <div className={styles.head}>
        <h2>Plan challenges</h2>
        {!making && !editing && (
          <button type="button" className="dim-button" onClick={() => setMaking(true)}>
            New challenge
          </button>
        )}
      </div>
      <p className={styles.dim}>Only you can see this part.</p>
      {list.length > 0 && (
        <ul className={styles.choices}>
          {list.map((c) => (
            <li key={c.id}>
              <span>
                <b>{c.title}</b>{' '}
                <span className={styles.dim}>
                  {c === info.current
                    ? 'Running now'
                    : `Starts ${weekName(c.starts)}, in ${countdown(c.starts - info.now)}`}
                  . {c.items.map((i) => i.name).join(' and ')}
                </span>
              </span>
              <span className={styles.row}>
                <button type="button" className="dim-button" onClick={() => setEditing(c)}>
                  Edit
                </button>
                <button type="button" className="dim-button" onClick={() => remove(c)}>
                  Delete
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {(making || editing) && (
        <PlanForm
          key={editing?.id ?? 'new'}
          editing={editing}
          running={editing !== undefined && editing.id === info.current?.id}
          info={info}
          onDone={done}
          onCancel={() => {
            setEditing(undefined);
            setMaking(false);
          }}
        />
      )}
    </section>
  );
}

function PlanForm({
  editing,
  running,
  info,
  onDone,
  onCancel,
}: {
  editing?: Challenge;
  running: boolean;
  info: ChallengeInfo;
  onDone: () => Promise<void>;
  onCancel: () => void;
}) {
  const defs = useD2Definitions()!;
  const store = useSelector(currentStoreSelector)!;
  const allItems = useSelector(allItemsSelector);
  const unlocked = useSelector(unlockedPlugSetItemsSelector(store.id));
  const pool = useMemo(
    () => readPool(defs, allItems, store.id, store.classType, unlocked),
    [defs, allItems, store.id, store.classType, unlocked],
  );
  const thisWeek = nextWeeklyReset(info.now) - WEEK;
  const taken = new Set(
    [...(info.current ? [info.current] : []), ...(info.planned ?? [])]
      .filter((c) => c.id !== editing?.id)
      .map((c) => c.starts),
  );
  const weeks = Array.from({ length: 13 }, (_, i) => thisWeek + i * WEEK).filter(
    (w) => !taken.has(w),
  );
  const [rolled, setRolled] = useState<Choice[]>([]);
  const [choice, setChoice] = useState<Choice>();
  const [plan, setPlan] = useState<Plan>(
    editing ?? { title: '', rules: '', items: [], twists: [], starts: weeks[0] },
  );
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<Plan>) => setPlan((p) => ({ ...p, ...change }));

  const choose = (c: Choice) => {
    const item = versions(defs, c.hash);
    const fair = fairTwists(c);
    setChoice(c);
    setPlan((p) => ({
      ...p,
      items: [item],
      twists: p.twists.filter((x) => fair.includes(x)),
      // Keep a title someone typed, replace one we made up
      title:
        !p.title || p.items.some((i) => p.title === `${i.name} week`)
          ? `${item.name} week`
          : p.title,
    }));
  };
  const spin = () => {
    const found = choicesIn(makeBuild(pool, { mode: 'PvP', chaos: true, random: Math.random }));
    if (found.length) {
      setRolled(found);
      choose(found[Math.floor(Math.random() * found.length)]);
    }
  };
  const fair = choice ? fairTwists(choice) : twists.map((x) => x.key);
  const spinTwist = () => {
    const others = fair.filter((x) => !plan.twists.includes(x));
    set({ twists: others.length ? [others[Math.floor(Math.random() * others.length)]] : [] });
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await planChallenge(plan, editing?.id);
      await onDone();
    } catch (err) {
      complain(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={styles.form} onSubmit={save}>
      {running ? (
        <p className={styles.dim}>
          This one has started, so the gear and the dates are fixed. You can still change the words.
        </p>
      ) : (
        <>
          <div className={styles.row}>
            <button
              type="button"
              data-sound="roll"
              className={clsx('dim-button', styles.primary)}
              onClick={spin}
            >
              {plan.items.length ? 'Spin again' : 'Spin a random build'}
            </button>
            {plan.items.length > 0 && (
              <button type="button" data-sound="roll" className="dim-button" onClick={spinTwist}>
                {plan.twists.length ? 'Another twist' : 'Add a random twist'}
              </button>
            )}
          </div>
          {rolled.length > 0 && (
            <fieldset className={styles.options}>
              <legend>Everyone has to use</legend>
              {rolled.map((c) => (
                <button
                  key={c.hash}
                  type="button"
                  aria-pressed={choice?.hash === c.hash}
                  className={clsx('dim-button', { selected: choice?.hash === c.hash })}
                  onClick={() => choose(c)}
                >
                  {c.name}
                </button>
              ))}
            </fieldset>
          )}
          {plan.items.length > 0 && (
            <fieldset className={styles.options}>
              <legend>Twist (optional)</legend>
              {twists
                .filter((x) => fair.includes(x.key))
                .map((x) => (
                  <button
                    key={x.key}
                    type="button"
                    aria-pressed={plan.twists.includes(x.key)}
                    className={clsx('dim-button', { selected: plan.twists.includes(x.key) })}
                    onClick={() => set({ twists: plan.twists.includes(x.key) ? [] : [x.key] })}
                  >
                    {x.name}
                  </button>
                ))}
            </fieldset>
          )}
        </>
      )}
      {plan.items.length > 0 && (
        <>
          <Needs challenge={plan} />
          <label>
            <span>Title</span>
            <input
              required
              maxLength={60}
              value={plan.title}
              onChange={(e) => set({ title: e.target.value })}
            />
          </label>
          <label>
            <span>Your own words (optional)</span>
            <textarea
              rows={3}
              maxLength={600}
              placeholder="What makes this one fun, or anything people should know"
              value={plan.rules}
              onChange={(e) => set({ rules: e.target.value })}
            />
          </label>
          {!running && (
            <label>
              <span>Week</span>
              <select value={plan.starts} onChange={(e) => set({ starts: Number(e.target.value) })}>
                {weeks.map((w) => (
                  <option key={w} value={w}>
                    {w === thisWeek
                      ? `This week, starts right away and ends ${weekName(w + WEEK)}`
                      : `${weekName(w)} to ${weekName(w + WEEK)}`}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
      <div className={styles.row}>
        {plan.items.length > 0 && (
          <button type="submit" disabled={busy} className={clsx('dim-button', styles.primary)}>
            {editing ? 'Save changes' : plan.starts === thisWeek ? 'Start it now' : 'Schedule it'}
          </button>
        )}
        <button type="button" className="dim-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
