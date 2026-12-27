import { signedOut, useDrafts, useSession } from 'app/community/client';
import { Build } from 'app/community/types';
import { useD2Definitions } from 'app/manifest/selectors';
import { loadLite, useItemDefs } from 'app/sign-in/lite-defs';
import { askToSignIn$ } from 'app/sign-in/sign-in';
import { Lines } from 'app/versions/Lines';
import { Saved, changesBetween, hashesIn } from 'app/versions/changes';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import * as styles from './Remix.m.scss';
import { RemixOf, Remixes, originalOf, realChanges, remixDraft } from './remix';

/** Opens a copy as a draft. */
export function RemixButton({ build }: { build: Build }) {
  const [drafts, setDrafts] = useDrafts();
  const session = useSession();
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className="dim-button"
      onClick={() => {
        if (signedOut()) {
          askToSignIn$.next('remix builds');
          return;
        }
        // Pressing it twice opens the draft that is there already
        const old = drafts.find((d) => d.remix && 'id' in d.remix && d.remix.id === build.id);
        const draft =
          old ?? remixDraft(build, { id: session?.user.id ?? '', name: session?.user.name ?? '' });
        if (!old) {
          setDrafts([draft, ...drafts]);
        }
        navigate(`../builds/${draft.id}/edit`);
      }}
    >
      Remix
    </button>
  );
}

/** What is different from the original. Undefined while names load, or when it can't be known. */
export function useRemixChanges(remix: Build['remix'], is: Saved | undefined) {
  const full = useD2Definitions();
  const defs = useItemDefs();
  const [failed, setFailed] = useState(false);
  const was = useMemo(
    () => (remix && 'id' in remix && is ? originalOf(remix, is) : undefined),
    [is, remix],
  );
  const hashes = useMemo(() => (was ? hashesIn(was) : []), [was]);
  useEffect(() => {
    if (!full && hashes.length) {
      loadLite('items', hashes).catch(() => setFailed(true));
    }
  }, [full, hashes]);
  const ready = failed || !hashes.some((h) => defs.isLoading?.(h));
  return useMemo(
    () => (was && is && ready ? changesBetween(defs, was, is).main : undefined),
    [defs, is, ready, was],
  );
}

/** "Remixed from ... by ...", with what changed. */
export function RemixCredit({
  remix,
  is,
  children,
}: {
  remix: NonNullable<Build['remix']>;
  is: Saved;
  children?: ReactNode;
}) {
  const changes = useRemixChanges(remix, is);
  return (
    <section className={styles.box} aria-label="Remix">
      <Credit remix={remix} />
      {changes && changes.length > 0 && (
        <>
          <h2>What changed</h2>
          <Lines list={changes} />
        </>
      )}
      {changes && !realChanges(changes).length && children}
    </section>
  );
}

function Credit({ remix }: { remix: NonNullable<Build['remix']> }) {
  if (!('id' in remix)) {
    return <p>This is a remix. The original is no longer available.</p>;
  }
  const { id, title, version, author }: RemixOf = remix;
  return (
    <p>
      Remixed from{' '}
      <Link to={`../builds/${id}`}>
        {title} {version}
      </Link>{' '}
      by <Link to={`../creators/${author.id}`}>{author.name}</Link>
    </p>
  );
}

/** On the original: what people made from it. */
export function RemixList({ remixes }: { remixes: Remixes }) {
  return (
    <section>
      <h2>Remixes ({remixes.n})</h2>
      <ul className={styles.list}>
        {remixes.top.map((r) => (
          <li key={r.id}>
            <Link to={`../builds/${r.id}`}>
              {r.title} {r.version}
            </Link>
            <span>
              by {r.author.name}, {r.up} {r.up === 1 ? 'upvote' : 'upvotes'}
            </span>
          </li>
        ))}
      </ul>
      {remixes.n > remixes.top.length && (
        <p>These are the {remixes.top.length} with the most upvotes.</p>
      )}
    </section>
  );
}
