/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import * as styles from 'app/community/Community.m.scss';
import { Build } from 'app/community/types';
import { showNotification } from 'app/notifications/notifications';
import ShareCard from 'app/share-card/ShareCard';
import clsx from 'clsx';
import { useState } from 'react';
import { Link } from 'react-router';
import * as post from './Post.m.scss';

/** What you see right after posting. */
export default function Posted({ build, next }: { build: Build; next: Build[] }) {
  const [sharing, setSharing] = useState(false);
  const link = `${$BUILDS_API_URL}/b/${build.id}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      showNotification({ type: 'success', title: 'Link copied' });
    } catch {
      showNotification({ type: 'error', title: "Couldn't copy the link", body: link });
    }
  };
  return (
    <div className={post.done}>
      <h1>
        {build.title} {build.version} is posted
      </h1>
      <p>Anyone with the link can see it, even without signing in.</p>
      <input
        readOnly
        aria-label="Link to your build"
        value={link}
        onFocus={(e) => e.target.select()}
      />
      <div className={styles.row}>
        <button type="button" className={clsx('dim-button', styles.primary)} onClick={copy}>
          Copy link
        </button>
        <button type="button" className="dim-button" onClick={() => setSharing(true)}>
          Share image
        </button>
        <Link className="dim-button" to={`../builds/${build.id}`}>
          See the post
        </Link>
        {next.length ? (
          <Link className="dim-button" to={editLink(next)}>
            Next: {next[0].title} ({next.length} left)
          </Link>
        ) : (
          <Link className="dim-button" to="../builds/new">
            Post another
          </Link>
        )}
      </div>
      {sharing && (
        <ShareCard
          build={build}
          shared={build.loadout}
          wishlist={false}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  );
}

/** The edit page for the first draft, which then offers the rest one by one. */
export function editLink(drafts: { id: string }[]) {
  const [first, ...rest] = drafts;
  return `../builds/${first.id}/edit${rest.length ? `?next=${rest.map((d) => d.id).join(',')}` : ''}`;
}
