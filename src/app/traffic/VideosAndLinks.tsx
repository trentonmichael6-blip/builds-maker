/* eslint css-modules/no-unused-class: off -- the forms for videos and links share one stylesheet */
import { ChallengeInfo, getChallenge } from 'app/challenge/client';
import { complain } from 'app/community/VoteBox';
import { listBuilds } from 'app/community/client';
import { Build } from 'app/community/types';
import CopyButton from 'app/dim-ui/CopyButton';
import ExternalLink from 'app/dim-ui/ExternalLink';
import useConfirm from 'app/dim-ui/useConfirm';
import Form, { Send } from 'app/forms/Form';
import { showNotification } from 'app/notifications/notifications';
import { showUndo } from 'app/notifications/undo';
import { errorMessage } from 'app/utils/errors';
import clsx from 'clsx';
import { useCallback, useEffect, useState } from 'react';
import LinkForm, { siteUrl } from './LinkForm';
import * as styles from './Manage.m.scss';
import VideoList from './VideoList';
import {
  Channel,
  LinkTotals,
  ShortLink,
  SiteVideo,
  deleteLink,
  forgetHome,
  getTotals,
  getVideos,
  saveChannel,
} from './client';
import { nextSlug } from './links';

/** On the Owner page: the channel, its videos, short links and what they bring in. */
export default function VideosAndLinks({ me }: { me: string }) {
  const [data, setData] = useState<{ channel: Channel | null; videos: SiteVideo[] }>();
  const [totals, setTotals] = useState<LinkTotals>();
  const [builds, setBuilds] = useState<Build[]>([]);
  const [challenges, setChallenges] = useState<ChallengeInfo>();
  const [channel, setChannel] = useState<string>();
  const [form, setForm] = useState<{ link?: ShortLink }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dialog, confirm] = useConfirm();

  const loadVideos = useCallback(async () => {
    forgetHome();
    setData(await getVideos(me));
  }, [me]);
  const loadLinks = useCallback(async () => setTotals(await getTotals()), []);
  useEffect(() => {
    const failed = (e: unknown) => setError(errorMessage(e));
    loadVideos().catch(failed);
    loadLinks().catch(failed);
    listBuilds({ sort: 'new', mode: '', classType: '', q: '', page: 0, author: me })
      .then((r) => setBuilds(r.builds.filter((b) => !b.hidden)))
      .catch(failed);
    getChallenge().then(setChallenges).catch(failed);
  }, [me, loadVideos, loadLinks]);

  const save = async (url: string) => {
    const saved = await saveChannel(url);
    forgetHome();
    setData(saved);
    setChannel(undefined);
    return saved;
  };
  const takeOff = async (old: string) => {
    setBusy(true);
    try {
      await save('');
      showUndo('Your channel is off the site', () =>
        save(`https://www.youtube.com/channel/${old}`).catch(complain),
      );
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (l: ShortLink) => {
    if (
      await confirm(
        `Delete /${l.slug}? It stops working everywhere you shared it, and its visit count is erased.`,
      )
    ) {
      try {
        await deleteLink(l.slug);
        await loadLinks();
      } catch (e) {
        complain(e);
      }
    }
  };
  const pageName = (target: string) => {
    const [kind, id] = target.split('/');
    const c = [challenges?.current, ...(challenges?.past ?? [])].find((x) => x?.id === id);
    const b = builds.find((x) => x.id === id);
    return kind === 'challenge' && c
      ? c.title
      : kind === 'builds' && b
        ? b.title
        : ({ builds: 'All builds', tested: 'Tested builds', wheel: 'Exotic Wheel' }[target] ??
          target);
  };

  const links = totals?.links ?? [];
  const formFor = (link?: ShortLink) => (
    <LinkForm
      key={link?.slug ?? 'new'}
      link={link}
      taken={links.map((l) => l.slug)}
      suggested={nextSlug(links.map((l) => l.slug))}
      challenges={challenges}
      builds={builds}
      videos={data?.videos ?? []}
      onCancel={() => setForm(undefined)}
      onDone={async () => {
        setForm(undefined);
        await loadLinks();
      }}
    />
  );

  return (
    <section className={styles.section}>
      {dialog}
      <h2>Videos and links</h2>
      {error && <p className={styles.gold}>{error}</p>}

      <h3>Your YouTube channel</h3>
      {data?.channel && channel === undefined ? (
        <div className={styles.row}>
          <ExternalLink
            className="dim-button"
            href={`https://www.youtube.com/channel/${data.channel.id}`}
          >
            Open it
          </ExternalLink>
          <button type="button" className="dim-button" onClick={() => setChannel('')}>
            Change
          </button>
          <button
            type="button"
            className="dim-button"
            disabled={busy}
            onClick={() => takeOff(data.channel!.id)}
          >
            Take it off
          </button>
        </div>
      ) : (
        data && (
          <Form
            className={styles.channel}
            onSend={async () => {
              await save((channel ?? '').trim());
              showNotification({
                type: 'success',
                title: 'Your channel is saved',
                body: 'Your newest video shows on top of Builds now.',
              });
            }}
          >
            <label>
              <input
                required
                name="url"
                data-missing="Paste the link to your channel."
                aria-label="Link to your YouTube channel"
                maxLength={200}
                autoCapitalize="none"
                spellCheck={false}
                placeholder="https://youtube.com/@name"
                value={channel ?? ''}
                onChange={(e) => setChannel(e.target.value)}
              />
            </label>
            <Send className={styles.primary} busy="Looking…">
              Save
            </Send>
            {data.channel && (
              <button type="button" className="dim-button" onClick={() => setChannel(undefined)}>
                Cancel
              </button>
            )}
          </Form>
        )
      )}

      <h3>Your videos</h3>
      <p className={styles.dim}>
        The newest one shows on top of Builds and Today by itself. Pin one to keep it there instead.
      </p>
      {data && <VideoList videos={data.videos} onChange={loadVideos} />}

      <h3>Short links</h3>
      <p className={styles.dim}>
        Put one in each video&apos;s description. Only you can see the counts. They are totals, and
        your own visits don&apos;t count.
      </p>
      {totals && (
        <>
          <ul className={styles.list}>
            {links.map((l) =>
              form?.link?.slug === l.slug ? (
                <li key={l.slug}>{formFor(l)}</li>
              ) : (
                <li key={l.slug}>
                  <div className={styles.what}>
                    <b className={styles.slug}>/{l.slug}</b>
                    <span>opens {pageName(l.target)}</span>
                    {l.label && <span className={styles.dim}>{l.label}</span>}
                  </div>
                  <dl className={styles.numbers}>
                    <Total name="visits" all={l.visits} week={l.visitsWeek} />
                    {l.video ? (
                      <Total name="YouTube clicks" all={l.clicks} week={l.clicksWeek} />
                    ) : (
                      <div className={styles.dim}>No video set</div>
                    )}
                  </dl>
                  <div className={styles.actions}>
                    <CopyButton text={siteUrl() + l.slug} label={`Copy the link /${l.slug}`}>
                      Copy
                    </CopyButton>
                    <button
                      type="button"
                      className="dim-button"
                      onClick={() => setForm({ link: l })}
                    >
                      Change
                    </button>
                    <button type="button" className="dim-button" onClick={() => remove(l)}>
                      Delete
                    </button>
                  </div>
                </li>
              ),
            )}
          </ul>
          {form && !form.link ? (
            formFor()
          ) : (
            <button
              type="button"
              className={clsx('dim-button', styles.primary)}
              onClick={() => setForm({})}
            >
              Make a short link
            </button>
          )}
          <dl className={clsx(styles.numbers, styles.subscribe)}>
            <Total
              name="clicks on Subscribe"
              all={totals.subscribe.clicks}
              week={totals.subscribe.clicksWeek}
            />
          </dl>
        </>
      )}
    </section>
  );
}

function Total({ name, all, week }: { name: string; all: number; week: number }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{all.toLocaleString()}</dd>
      <span>{week.toLocaleString()} in 7 days</span>
    </div>
  );
}
