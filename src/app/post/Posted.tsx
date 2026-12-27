/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import * as styles from 'app/community/Community.m.scss';
import { buildLink } from 'app/community/links';
import { Build } from 'app/community/types';
import CopyButton from 'app/dim-ui/CopyButton';
import Progress from 'app/dim-ui/Progress';
import ShareCard from 'app/share-card/ShareCard';
import { useState } from 'react';
import { Link } from 'react-router';
import * as post from './Post.m.scss';

/** What you see right after posting. */
export default function Posted({
  build,
  next,
  of,
}: {
  build: Build;
  next: Build[];
  /** How many were picked to post in a row */
  of: number;
}) {
  const [sharing, setSharing] = useState(false);
  const link = buildLink(build);
  return (
    <div className={post.done}>
      <h1>
        {build.title} {build.version} is posted
      </h1>
      {of > 1 && (
        <Progress now={of - next.length} max={of} label={`${of - next.length} of ${of} done`} />
      )}
      <p>Anyone with the link can see it, even without signing in.</p>
      <input
        readOnly
        aria-label="Link to your build"
        value={link}
        onFocus={(e) => e.target.select()}
      />
      <div className={styles.row}>
        <CopyButton text={link} className={styles.primary}>
          Copy link
        </CopyButton>
        <button type="button" className="dim-button" onClick={() => setSharing(true)}>
          Share image
        </button>
        <Link className="dim-button" to={`../builds/${build.id}`}>
          See the post
        </Link>
        {next.length ? (
          <Link className="dim-button" to={editLink(next, of)}>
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
export function editLink(drafts: { id: string }[], of = drafts.length) {
  const [first, ...rest] = drafts;
  return `../builds/${first.id}/edit${of > 1 ? `?of=${of}&next=${rest.map((d) => d.id).join(',')}` : ''}`;
}
