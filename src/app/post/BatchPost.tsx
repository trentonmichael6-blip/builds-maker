/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import * as styles from 'app/community/Community.m.scss';
import { useDrafts } from 'app/community/client';
import { Build } from 'app/community/types';
import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import { DimItem } from 'app/inventory/item-types';
import { Loadout } from 'app/loadout/loadout-types';
import { showNotification } from 'app/notifications/notifications';
import clsx from 'clsx';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import * as post from './Post.m.scss';
import { editLink } from './Posted';
import { asDraft, blankForm, fillForm, makeBuild } from './form';
import { DAILY_POSTS, useMyPosts } from './my-posts';
import { toSource } from './source';
import { sameBuild, splitVersion } from './version';

/** Pick several loadouts, get a draft of each, then check and post them one by one. */
export default function BatchPost({
  defs,
  loadouts,
  allItems,
  author,
}: {
  defs: D2ManifestDefinitions;
  loadouts: Loadout[];
  allItems: DimItem[];
  author: Build['author'];
}) {
  const navigate = useNavigate();
  const [drafts, setDrafts] = useDrafts();
  const { posts, left } = useMyPosts();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const shown = loadouts.filter((l) => l.name.toLowerCase().includes(query.trim().toLowerCase()));

  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) {
      next.add(id);
    }
    setPicked(next);
  };
  const start = () => {
    const now = Date.now();
    const made: Build[] = [];
    const skipped: string[] = [];
    for (const l of loadouts.filter((x) => picked.has(x.id))) {
      try {
        const form = fillForm(defs, blankForm, toSource(defs, l, allItems, 'saved'));
        made.push(asDraft(makeBuild(defs, form, author), form, `draft-${now + made.length}`, now));
      } catch {
        skipped.push(l.name);
      }
    }
    if (skipped.length) {
      showNotification({
        type: 'warning',
        title: 'Some were skipped',
        body: `Nothing to post in ${skipped.join(', ')}.`,
      });
    }
    if (made.length) {
      setDrafts([...made, ...drafts]);
      navigate(editLink(made));
    }
  };

  return (
    <>
      <h1>Post several builds</h1>
      <p>
        Pick the loadouts. Each one becomes a draft with the details filled in. Then you check and
        post them one at a time. Nothing goes up by itself.
      </p>
      <p className={styles.dim}>
        You can post {DAILY_POSTS} builds a day.
        {left !== undefined && ` You have ${left} left today.`} Any others wait in your drafts.
      </p>
      <div className={styles.filters}>
        <input
          type="search"
          aria-label="Search your loadouts"
          placeholder="Search your loadouts"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {!loadouts.length && (
        <p className={styles.notice}>
          You don&apos;t have any saved loadouts yet. <Link to="../loadouts">Make one first</Link>.
        </p>
      )}
      <div className={post.picks}>
        {shown.map((l) => {
          const { title, version } = splitVersion(l.name);
          const old = sameBuild(title, l.classType, posts);
          return (
            <label key={l.id} className={post.pick}>
              <input type="checkbox" checked={picked.has(l.id)} onChange={() => toggle(l.id)} />
              <span>
                {l.name}
                {old && (
                  <span className={styles.dim}>
                    {old.version === (version ?? '1.0')
                      ? 'You already posted this version'
                      : `You posted version ${old.version}`}
                  </span>
                )}
              </span>
            </label>
          );
        })}
      </div>
      <div className={post.bar}>
        <button
          type="button"
          className={clsx('dim-button', styles.primary)}
          disabled={!picked.size}
          onClick={start}
        >
          {picked.size === 1 ? 'Make 1 draft' : `Make ${picked.size || ''} drafts`}
        </button>
        <Link className="dim-button" to="../builds/new">
          Back
        </Link>
        {picked.size > (left ?? DAILY_POSTS) && (
          <span className={styles.dim}>
            That is more than you can post today. The rest stay in your drafts.
          </span>
        )}
      </div>
    </>
  );
}
