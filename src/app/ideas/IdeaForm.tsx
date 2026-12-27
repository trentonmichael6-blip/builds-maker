/* eslint css-modules/no-unused-class: off -- the idea parts share one stylesheet */
import Trap, { trapped } from 'app/community/Trap';
import { complain } from 'app/community/VoteBox';
import { ensureSession, getBuild } from 'app/community/client';
import { Build } from 'app/community/types';
import Form, { Send } from 'app/forms/Form';
import { useKept } from 'app/forms/kept';
import { showNotification } from 'app/notifications/notifications';
import { usePageReady } from 'app/sign-in/page-ready';
import { useEffect, useState } from 'react';
import BuildLink from './BuildLink';
import * as styles from './Ideas.m.scss';
import { Title, getTitles, postIdea, voteIdea } from './client';
import { buildIn, similar } from './similar';

type Found = Build | 'looking' | 'missing' | undefined;

/** Look a pasted build up once they stop typing. */
function useBuild(typed: string): Found {
  const [found, setFound] = useState<{ typed: string; build: Found }>();
  const id = buildIn(typed);
  useEffect(() => {
    if (!id) {
      return;
    }
    let canceled = false;
    const done = (build: Found) => !canceled && setFound({ typed: id, build });
    const timer = setTimeout(() => {
      getBuild(id).then(
        (b) => done(b.hidden ? 'missing' : b),
        () => done('missing'),
      );
    }, 400);
    return () => {
      canceled = true;
      clearTimeout(timer);
    };
  }, [id]);
  if (!typed.trim()) {
    return undefined;
  }
  return !id ? 'missing' : found?.typed === id ? found.build : 'looking';
}

export default function IdeaForm({
  onPosted,
  onCancel,
}: {
  onPosted: () => void;
  onCancel: () => void;
}) {
  const [{ title, text, link }, setWords, clear] = useKept('idea', {
    title: '',
    text: '',
    link: '',
  });
  const [titles, setTitles] = useState<Title[]>([]);
  const [voted, setVoted] = useState<string[]>([]);
  const build = useBuild(link);
  const found = typeof build === 'object' ? build : undefined;
  usePageReady(undefined, 'cards', found?.loadout.equipped.map((i) => i.hash) ?? []);

  useEffect(() => {
    // The server checks for repeats too, so this can fail quietly
    getTitles().then(setTitles, () => undefined);
  }, []);

  const { same, close } = similar(title, titles);
  const matches = same ? [same] : close;
  const vote = async (t: Title) => {
    try {
      await voteIdea(t.id, true);
      setVoted((v) => [...v, t.id]);
    } catch (e) {
      complain(e);
    }
  };
  const post = async () => {
    await ensureSession();
    await postIdea({
      title: title.trim(),
      text: text.trim(),
      build: found?.id ?? '',
      ...trapped(),
    });
    clear();
    showNotification({
      type: 'success',
      title: 'Your idea is up',
      body: 'It is in your list below. People can vote for it now.',
    });
    onPosted();
  };

  return (
    <Form
      className={styles.form}
      check={() => ({
        title: same && 'This idea is already here. Vote for it instead.',
        build:
          build === 'looking'
            ? 'Still looking for that build. Try again in a second.'
            : build === 'missing' &&
              "That build isn't on this site. Copy the address of its page and paste it here.",
      })}
      onSend={post}
    >
      <Trap />
      <h2>Post an idea</h2>
      <label>
        The idea
        <input
          type="text"
          dir="auto"
          name="title"
          autoFocus
          required
          data-missing="Write your idea first."
          maxLength={80}
          placeholder="A sword build that never uses a gun"
          value={title}
          onChange={(e) => setWords((w) => ({ ...w, title: e.target.value }))}
        />
        <small>{title.length} of 80</small>
      </label>
      <div role="status">
        {matches.length > 0 && (
          <div className={styles.matches}>
            <p>
              {same
                ? 'This one is already here. Vote for it instead.'
                : 'Is it one of these? A vote helps more than a second post.'}
            </p>
            <ul>
              {matches.map((t) => (
                <li key={t.id}>
                  <span dir="auto">
                    {t.title}{' '}
                    <small>
                      {t.status === 'picked'
                        ? 'Picked'
                        : `${t.votes} ${t.votes === 1 ? 'vote' : 'votes'}`}
                    </small>
                  </span>
                  {t.status === 'open' && (
                    <button
                      type="button"
                      data-sound="vote"
                      className="dim-button"
                      aria-label={`Vote for ${t.title}`}
                      disabled={voted.includes(t.id)}
                      onClick={() => vote(t)}
                    >
                      {voted.includes(t.id) ? 'Voted' : 'Vote'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <label>
        More about it, if it needs it
        <textarea
          dir="auto"
          name="text"
          rows={3}
          maxLength={500}
          value={text}
          onChange={(e) => setWords((w) => ({ ...w, text: e.target.value }))}
        />
        <small>{text.length} of 500</small>
      </label>
      <label>
        A build on this site, if there is one
        <input
          type="text"
          name="build"
          inputMode="url"
          autoComplete="off"
          maxLength={300}
          placeholder="Paste the address of its page"
          value={link}
          onChange={(e) => setWords((w) => ({ ...w, link: e.target.value }))}
        />
      </label>
      <div role="status">
        {build === 'looking' && <p className={styles.dim}>Looking for that build…</p>}
        {found && (
          <BuildLink
            build={{
              id: found.id,
              title: found.title,
              look: { ...found, equipped: found.loadout.equipped.map((i) => i.hash) },
            }}
          />
        )}
      </div>
      <div className={styles.row}>
        <Send className={styles.primary} busy="Posting…">
          Post idea
        </Send>
        <button
          type="button"
          className="dim-button"
          onClick={() => {
            clear();
            onCancel();
          }}
        >
          Cancel
        </button>
        <span className={styles.dim}>3 a day. Your name shows on it.</span>
      </div>
    </Form>
  );
}
