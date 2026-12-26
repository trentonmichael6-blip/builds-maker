/* eslint css-modules/no-unused-class: off -- the wheel's parts share one stylesheet */
import { twists } from 'app/challenge/rules';
import { complain } from 'app/community/VoteBox';
import useConfirm from 'app/dim-ui/useConfirm';
import { showNotification } from 'app/notifications/notifications';
import clsx from 'clsx';
import { useState } from 'react';
import * as styles from './Wheel.m.scss';
import { WheelRule, getRules, saveRules } from './client';

const MAX = 40;
interface Row extends WheelRule {
  id: number;
}
let lastId = 0;
const rowOf = (r: WheelRule): Row => ({ ...r, id: ++lastId });

/** Owner only: change what the second wheel can land on. */
export default function RulesEditor({
  rules,
  onSaved,
}: {
  rules: WheelRule[];
  onSaved: (rules: WheelRule[]) => void;
}) {
  const [rows, setRows] = useState<Row[]>();
  const [busy, setBusy] = useState(false);
  const [dialog, confirm] = useConfirm();
  const save = async (list: WheelRule[]) => {
    setBusy(true);
    try {
      await saveRules(list.map(({ text, twist }) => ({ text, ...(twist && { twist }) })));
      onSaved(await getRules());
      setRows(undefined);
      showNotification({ type: 'success', title: 'Rules saved' });
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };
  if (!rows) {
    return (
      <button type="button" className="dim-button" onClick={() => setRows(rules.map(rowOf))}>
        Edit the rules
      </button>
    );
  }
  const change = (id: number, to: Partial<WheelRule>) =>
    setRows(rows.map((r) => (r.id === id ? { ...r, ...to } : r)));
  return (
    <form
      className={styles.editor}
      onSubmit={(e) => {
        e.preventDefault();
        save(rows);
      }}
    >
      {dialog}
      <p className={styles.dim}>Only you can see this part. Everyone spins the list you save.</p>
      <ul>
        {rows.map((r, i) => (
          <li key={r.id}>
            <input
              aria-label={`Rule ${i + 1}`}
              required
              maxLength={80}
              placeholder="No super"
              value={r.text}
              onChange={(e) => change(r.id, { text: e.target.value })}
            />
            <select
              aria-label={`How rule ${i + 1} is checked`}
              value={r.twist ?? ''}
              onChange={(e) => change(r.id, { twist: e.target.value || undefined })}
            >
              <option value="">On trust</option>
              {twists.map((t) => (
                <option key={t.key} value={t.key}>
                  Checked: {t.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="dim-button"
              aria-label={`Remove rule ${i + 1}`}
              onClick={() => setRows(rows.filter((x) => x.id !== r.id))}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <div className={styles.row}>
        <button
          type="button"
          className="dim-button"
          disabled={rows.length >= MAX}
          onClick={() => setRows([...rows, rowOf({ text: '' })])}
        >
          Add a rule
        </button>
        <button
          type="submit"
          className={clsx('dim-button', styles.primary)}
          disabled={busy || !rows.length}
        >
          Save rules
        </button>
        <button type="button" className="dim-button" onClick={() => setRows(undefined)}>
          Cancel
        </button>
        <button
          type="button"
          className="dim-button"
          disabled={busy}
          onClick={async () => {
            if (await confirm('Replace your list with the one the site came with?')) {
              await save([]);
            }
          }}
        >
          Use the original list
        </button>
      </div>
    </form>
  );
}
