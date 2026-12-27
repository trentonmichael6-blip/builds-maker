/* eslint css-modules/no-unused-class: off -- the wheel's parts share one stylesheet */
import { twists } from 'app/challenge/rules';
import { complain } from 'app/community/VoteBox';
import Form, { Send } from 'app/forms/Form';
import { showNotification } from 'app/notifications/notifications';
import { showUndo } from 'app/notifications/undo';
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
  const save = async (list: WheelRule[]) => {
    await saveRules(list.map(({ text, twist }) => ({ text, ...(twist && { twist }) })));
    onSaved(await getRules());
    setRows(undefined);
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
    <Form
      className={styles.editor}
      onSend={async () => {
        await save(rows);
        showNotification({ type: 'success', title: 'Rules saved' });
      }}
    >
      <p className={styles.dim}>Only you can see this part. Everyone spins the list you save.</p>
      <ul>
        {rows.map((r, i) => (
          <li key={r.id}>
            <label>
              <input
                data-missing="Write the rule, or remove it."
                aria-label={`Rule ${i + 1}`}
                required
                maxLength={80}
                placeholder="No super"
                value={r.text}
                onChange={(e) => change(r.id, { text: e.target.value })}
              />
            </label>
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
        <Send className={styles.primary} busy="Saving…" disabled={!rows.length}>
          Save rules
        </Send>
        <button type="button" className="dim-button" onClick={() => setRows(undefined)}>
          Cancel
        </button>
        <button
          type="button"
          className="dim-button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await save([]);
              showUndo('The original list is back', () => save(rules).catch(complain));
            } catch (e) {
              complain(e);
            } finally {
              setBusy(false);
            }
          }}
        >
          Use the original list
        </button>
      </div>
    </Form>
  );
}
