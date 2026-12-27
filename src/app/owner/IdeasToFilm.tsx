/* eslint css-modules/no-unused-class: off -- the owner page's parts share one stylesheet */
import { Empty, Problem, Waiting } from 'app/dim-ui/State';
import Answer from 'app/ideas/Answer';
import { Idea, getIdeas } from 'app/ideas/client';
import { errorMessage } from 'app/utils/errors';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import * as styles from './Owner.m.scss';

/** The ideas already picked, then the most wanted open ones. */
export default function IdeasToFilm() {
  const [ideas, setIdeas] = useState<Idea[]>();
  const [error, setError] = useState('');
  const load = useCallback(
    () =>
      Promise.all([getIdeas('picked'), getIdeas('top')]).then(
        ([picked, top]) => {
          setIdeas([...picked.ideas.slice(0, 5), ...top.ideas.slice(0, 5)]);
          setError('');
        },
        (e) => setError(errorMessage(e)),
      ),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  return (
    <section>
      <h2>Ideas to film</h2>
      {error && <Problem onRetry={load}>{error}</Problem>}
      {!ideas && !error && <Waiting>Loading ideas</Waiting>}
      {ideas?.length === 0 && <Empty>No open ideas yet.</Empty>}
      <ul className={styles.list}>
        {ideas?.map((i) => (
          <li key={i.id}>
            <div className={styles.what}>
              <Link to={`../ideas?idea=${i.id}`} dir="auto">
                {i.title}
              </Link>{' '}
              <span className={styles.dim}>
                {i.votes} {i.votes === 1 ? 'vote' : 'votes'}
              </span>
              {i.status === 'picked' && <span className={styles.hidden}> Picked</span>}
              {i.build && (
                <p>
                  Build: <Link to={`../builds/${i.build.id}`}>{i.build.title}</Link>
                </p>
              )}
            </div>
            <Answer key={i.status} idea={i} onDone={load} />
          </li>
        ))}
      </ul>
      <p>
        <Link to="../ideas">See all ideas</Link>
      </p>
    </section>
  );
}
