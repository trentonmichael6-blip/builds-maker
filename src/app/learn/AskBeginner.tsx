/* eslint css-modules/no-unused-class: off -- the beginner parts share one stylesheet */
import { Build } from 'app/community/types';
import Form, { Send } from 'app/forms/Form';
import { showDone } from 'app/notifications/undo';
import { useItemDefs } from 'app/sign-in/lite-defs';
import { errorMessage } from 'app/utils/errors';
import { useEffect, useState } from 'react';
import * as styles from './Learn.m.scss';
import { Asked, askBeginner, dropBeginner, getAsked } from './client';
import { expansionKeys, expansions } from './expansions';

/** For the author: ask for the "Beginner friendly" tag. */
export default function AskBeginner({
  build,
  gear,
  onChange,
}: {
  build: Build;
  gear: number[];
  onChange: () => void;
}) {
  const defs = useItemDefs();
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState<Asked>();
  const [error, setError] = useState('');
  const [why, setWhy] = useState('');
  const [needs, setNeeds] = useState<string[]>([]);
  const [free, setFree] = useState(false);
  const [simple, setSimple] = useState(false);
  const [swaps, setSwaps] = useState<Record<number, string>>({});
  useEffect(() => {
    if (open) {
      getAsked(build.id).then(
        (r) => {
          setAsked(r);
          setWhy(r.sheet?.why ?? '');
          setNeeds([...new Set([...(r.sheet?.needs ?? []), ...r.found.needs])]);
          setFree(r.sheet?.free ?? false);
          setSwaps(r.sheet?.swaps ?? {});
          setSimple(Boolean(r.sheet));
        },
        (e) => setError(errorMessage(e)),
      );
    }
  }, [open, build.id]);

  return (
    <details className={styles.ask} data-print="no" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Is this good for new players?</summary>
      {error && <p className={styles.notice}>{error}</p>}
      {asked &&
        (asked.found.hard.length > 0 ? (
          <p>
            It can&apos;t get the &quot;Beginner friendly&quot; tag, because these are hard to get:{' '}
            {asked.found.hard.join(', ')}.
          </p>
        ) : (
          <Form
            className={styles.form}
            check={() => ({
              why: !why.trim() && 'Say in one line why it is easy.',
              simple: !simple && 'Tick this if it is true.',
            })}
            onSend={async () => {
              const { live } = await askBeginner(build.id, {
                why: why.trim(),
                needs,
                free: free && !needs.length,
                simple,
                swaps,
              });
              showDone(
                live ? 'It has the Beginner friendly tag' : 'Sent. The owner checks it first.',
              );
              setAsked({ ...asked, sheet: asked.sheet, ok: live });
              onChange();
            }}
          >
            {asked.sheet && (
              <p>{asked.ok ? 'This build has the tag.' : 'Waiting for the owner to check it.'}</p>
            )}
            <label>
              <span>Why it&apos;s easy</span>
              <input
                name="why"
                maxLength={200}
                required
                data-missing="Say in one line why it is easy."
                placeholder="Shoot, throw a grenade, heal. Every gun drops from normal matches."
                value={why}
                onChange={(e) => setWhy(e.target.value)}
              />
            </label>
            <fieldset>
              <legend>Expansions it needs</legend>
              <div className={styles.ticks}>
                {expansionKeys.map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={needs.includes(k)}
                      disabled={asked.found.needs.includes(k)}
                      onChange={(e) =>
                        setNeeds(e.target.checked ? [...needs, k] : needs.filter((x) => x !== k))
                      }
                    />
                    <span>{expansions[k]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {!needs.length && (
              <label className={styles.tick}>
                <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} />
                <span>I checked every item, and all of it is free to get</span>
              </label>
            )}
            {asked.found.unsure.length > 0 && (
              <p className={styles.dim}>
                Bungie&apos;s data doesn&apos;t say where these come from, so double-check them:{' '}
                {asked.found.unsure.join(', ')}.
              </p>
            )}
            <fieldset>
              <legend>An easier swap for each item (optional)</legend>
              {gear.map((h) => (
                <label key={h}>
                  <span>{defs.InventoryItem.getOptional(h)?.displayProperties.name}</span>
                  <input
                    maxLength={120}
                    placeholder="Any pulse rifle"
                    value={swaps[h] ?? ''}
                    onChange={(e) => setSwaps({ ...swaps, [h]: e.target.value })}
                  />
                </label>
              ))}
            </fieldset>
            <label className={styles.tick}>
              <input
                type="checkbox"
                name="simple"
                checked={simple}
                onChange={(e) => setSimple(e.target.checked)}
              />
              <span>It is simple to play: a few easy steps and no tricky timing</span>
            </label>
            <div className={styles.row}>
              <Send className={styles.primary} busy="Sending…">
                {asked.sheet ? 'Save' : 'Ask for the tag'}
              </Send>
              {asked.sheet && (
                <button
                  type="button"
                  className="dim-button"
                  onClick={() =>
                    dropBeginner(build.id).then(
                      () => {
                        setAsked({ ...asked, sheet: null, ok: false });
                        showDone('The tag is off');
                        onChange();
                      },
                      (e) => setError(errorMessage(e)),
                    )
                  }
                >
                  Take the tag off
                </button>
              )}
            </div>
          </Form>
        ))}
    </details>
  );
}
