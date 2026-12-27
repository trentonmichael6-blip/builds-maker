/* eslint css-modules/no-unused-class: off -- the owner page's parts share one stylesheet */
import { showNotification } from 'app/notifications/notifications';
import { errorMessage } from 'app/utils/errors';
import { useCallback, useEffect, useState } from 'react';
import * as styles from './Owner.m.scss';
import { DiscordChannel, DiscordState, getDiscord, testDiscord } from './client';

const channels: { id: DiscordChannel; name: string; about: string; secret: string }[] = [
  {
    id: 'news',
    name: 'News channel',
    about: 'Wheel spins, voting reminders, the top 5 and site updates.',
    secret: 'DISCORD_NEWS_WEBHOOK',
  },
  {
    id: 'bugs',
    name: 'Private bug channel',
    about: 'Bug reports. Make sure only you can see this channel.',
    secret: 'DISCORD_BUGS_WEBHOOK',
  },
];

/** Is Discord set up, and does it work? The addresses themselves never come here. */
export default function Discord() {
  const [state, setState] = useState<DiscordState>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => getDiscord().then(setState, (e) => setError(errorMessage(e))), []);
  useEffect(() => {
    load();
  }, [load]);

  const test = async (channel: DiscordChannel) => {
    setBusy(true);
    try {
      await testDiscord(channel);
      showNotification({ type: 'success', title: 'Sent. Look in that channel.' });
    } catch (e) {
      showNotification({ type: 'error', title: 'It was not posted', body: errorMessage(e) });
    } finally {
      await load();
      setBusy(false);
    }
  };

  return (
    <section>
      <h2>Discord</h2>
      {error && <p className={styles.error}>{error}</p>}
      <ul className={styles.list}>
        {state &&
          channels.map((c) => (
            <li key={c.id}>
              <div className={styles.what}>
                <b>{c.name}</b>: {state[c.id].problem ?? (state[c.id].on ? 'On' : 'Not set up')}
                <p className={styles.dim}>{c.about}</p>
                {!state[c.id].on && (
                  <p className={styles.dim}>
                    Save its webhook link on GitHub as the secret {c.secret}, then run Publish site.
                  </p>
                )}
              </div>
              {state[c.id].on && (
                <div className={styles.actions}>
                  <button
                    type="button"
                    className="dim-button"
                    disabled={busy}
                    onClick={() => test(c.id)}
                  >
                    Send a test
                  </button>
                </div>
              )}
            </li>
          ))}
      </ul>
    </section>
  );
}
