/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import * as styles from 'app/community/Community.m.scss';
import { Loadout } from 'app/loadout/loadout-types';
import { errorMessage } from 'app/utils/errors';
import { ReactNode, useState } from 'react';
import { Link } from 'react-router';
import * as post from './Post.m.scss';
import { Source, readDimLink } from './source';

/** Choose the gear: a saved loadout, or a DIM link. */
export default function PickSource({
  loadouts,
  wearing,
  source,
  editing,
  onPick,
  children,
}: {
  loadouts: Loadout[];
  /** What their character has on, so a first build doesn't need a saved loadout */
  wearing?: () => Loadout;
  source?: Source;
  /** Already has gear, so picking is optional */
  editing: boolean;
  onPick: (loadout: Loadout, from: Source['from']) => void;
  children?: ReactNode;
}) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const read = async (text: string) => {
    if (!text.trim() || busy) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      onPick(await readDimLink(text), 'dim');
      setLink('');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const saved = source?.from === 'saved' ? source.key.slice('saved:'.length) : '';

  return (
    <>
      <div className={styles.formRow}>
        <label>
          <span>Gear</span>
          <select
            name="loadout"
            value={loadouts.some((l) => l.id === saved) ? saved : ''}
            onChange={(e) => {
              if (e.target.value === 'wearing' && wearing) {
                onPick(wearing(), 'finder');
                return;
              }
              const l = loadouts.find((x) => x.id === e.target.value);
              if (l) {
                onPick(l, 'saved');
              }
            }}
          >
            <option value="">
              {source && source.from !== 'saved'
                ? `${source.name || 'The gear you picked'}${source.from === 'dim' ? ' (from a DIM link)' : ''}`
                : editing
                  ? 'Keep the one it has'
                  : 'Pick your gear'}
            </option>
            {wearing && <option value="wearing">What I&apos;m wearing now</option>}
            {loadouts.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Or paste a DIM link</span>
          <span className={post.pasteRow}>
            <input
              name="dimLink"
              placeholder="dim.gg/..."
              autoComplete="off"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              onPaste={(e) => {
                const text = e.clipboardData.getData('text');
                if (/^\s*(?:https?:\/\/)?(?:dim\.gg|\w+\.destinyitemmanager\.com)\//.test(text)) {
                  e.preventDefault();
                  setLink(text.trim());
                  read(text);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  read(link);
                }
              }}
            />
            <button
              type="button"
              className="dim-button"
              disabled={busy || !link.trim()}
              onClick={() => read(link)}
            >
              {busy ? 'Reading…' : 'Use link'}
            </button>
          </span>
        </label>
        {children}
      </div>
      {error && <p className={styles.notice}>{error}</p>}
      {source?.from === 'dim' && (
        <p className={styles.dim}>
          Filled in from a DIM link. If someone else made this build, say who in the text.
        </p>
      )}
      {!loadouts.length && !source && !editing && (
        <p className={styles.dim}>
          You don&apos;t have any saved loadouts yet. Use what you&apos;re wearing, paste a link, or{' '}
          <Link to="../loadouts">make a loadout</Link>.
        </p>
      )}
    </>
  );
}
