/* eslint css-modules/no-unused-class: off -- the owner's parts share one stylesheet */
import { complain } from 'app/community/VoteBox';
import { listBuilds } from 'app/community/client';
import { Build } from 'app/community/types';
import CopyButton from 'app/dim-ui/CopyButton';
import useConfirm from 'app/dim-ui/useConfirm';
import Form, { Send } from 'app/forms/Form';
import { useEffect, useState } from 'react';
import { siteUrl } from './LinkForm';
import * as styles from './Manage.m.scss';
import { Post, deletePost, savePost } from './client';
import { Place, places, postName, postUrl, readTarget } from './links';

const other = 'other';
const linkTo = (p: Pick<Post, 'name' | 'source' | 'target'>) =>
  postUrl(p, siteUrl(), $BUILDS_API_URL ?? '');

const visits = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'visit' : 'visits'}`;

/** Makes a link for one post, so its visits can be told apart from the rest. */
export default function PostLinks({
  posts,
  counts,
  onChange,
}: {
  posts: Post[];
  counts: { key: string; n: number }[];
  onChange: () => Promise<void>;
}) {
  const [dialog, confirm] = useConfirm();
  const [builds, setBuilds] = useState<Build[]>([]);
  const [source, setSource] = useState<Place>('youtube');
  const [target, setTarget] = useState('builds');
  const [typed, setTyped] = useState('');
  const [label, setLabel] = useState('');
  const [made, setMade] = useState<Post>();
  useEffect(() => {
    listBuilds({ sort: 'new', mode: '', classType: '', q: '', page: 0 }).then(
      (r) => setBuilds(r.builds.slice(0, 15)),
      () => undefined,
    );
  }, []);
  const page = target === other ? readTarget(typed, siteUrl()) : target;

  return (
    <>
      {dialog}
      <h3>Links for posts</h3>
      <p className={styles.dim}>
        Make one for each post, so you can see which post brought people. For something you say out
        loud in a video, use a short link below.
      </p>
      <Form
        className={styles.form}
        check={() => ({
          label: !label.trim() && 'Write what you are posting, so you know it later.',
          target:
            page === undefined &&
            'That page is not on this site. Paste the address of a build, a challenge or a gun.',
        })}
        onSend={async () => {
          const post = {
            name: postName(
              label,
              source,
              posts.map((p) => p.name),
            ),
            source,
            target: page!,
            label: label.trim(),
          };
          await savePost(post);
          setMade({ ...post, created: Date.now() });
          setLabel('');
          await onChange();
        }}
      >
        <div className={styles.pair}>
          <label>
            <span>Where you will post it</span>
            <select
              name="source"
              value={source}
              onChange={(e) => setSource(e.target.value as Place)}
            >
              {Object.entries(places).map(([key, p]) => (
                <option key={key} value={key}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>What you are posting</span>
            <input
              required
              name="label"
              maxLength={80}
              placeholder="Daybreak clip"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </label>
        </div>
        <label>
          <span>Page it opens</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="builds">All builds</option>
            <option value="challenge">Weekly Challenge</option>
            <option value="tested">Tested builds</option>
            <option value="wheel">Exotic Wheel</option>
            <option value="ideas">Build ideas</option>
            <option value="guns">Guns</option>
            <option value="start">New to Destiny</option>
            {builds.length > 0 && (
              <optgroup label="Newest builds">
                {builds.map((b) => (
                  <option key={b.id} value={`builds/${b.id}`}>
                    {b.title} {b.version}
                  </option>
                ))}
              </optgroup>
            )}
            <option value={other}>Another page</option>
          </select>
          {target === other && (
            <input
              required
              name="target"
              aria-label="The page to open"
              maxLength={300}
              placeholder={`${siteUrl()}builds/...`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          )}
        </label>
        <div className={styles.row}>
          <Send className={styles.primary} busy="Making…">
            Make the link
          </Send>
        </div>
      </Form>
      {made && (
        <div className={styles.made} role="status">
          <b>Your link for {made.label}</b>
          <code>{linkTo(made)}</code>
          <CopyButton text={linkTo(made)} label="Copy the new link">
            Copy
          </CopyButton>
        </div>
      )}
      {posts.length > 0 && (
        <ul className={styles.list}>
          {posts.map((p) => (
            <li key={p.name}>
              <div className={styles.what}>
                <b>{p.label || p.name}</b>
                <span className={styles.dim}>
                  {places[p.source as Place]?.name ?? p.source}, opens {p.target || 'the home page'}
                </span>
              </div>
              <span>{visits(counts.find((c) => c.key === p.name)?.n ?? 0)} in 12 weeks</span>
              <div className={styles.actions}>
                <CopyButton text={linkTo(p)} label={`Copy the link for ${p.label || p.name}`}>
                  Copy
                </CopyButton>
                <button
                  type="button"
                  className="dim-button"
                  onClick={async () => {
                    if (
                      await confirm(
                        `Delete the link for ${p.label || p.name} and its count? The link still works where you posted it.`,
                      )
                    ) {
                      try {
                        await deletePost(p.name);
                        setMade((m) => (m?.name === p.name ? undefined : m));
                        await onChange();
                      } catch (e) {
                        complain(e);
                      }
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
