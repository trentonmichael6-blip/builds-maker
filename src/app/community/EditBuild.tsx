/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import Progress from 'app/dim-ui/Progress';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import Form, { Send } from 'app/forms/Form';
import { t } from 'app/i18next-t';
import { DimItem } from 'app/inventory/item-types';
import { allItemsSelector, currentStoreSelector } from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import { editLoadout } from 'app/loadout-drawer/loadout-events';
import { newLoadoutFromEquipped } from 'app/loadout-drawer/loadout-utils';
import { Loadout } from 'app/loadout/loadout-types';
import { loadoutsSelector } from 'app/loadout/loadouts-selector';
import { useD2Definitions } from 'app/manifest/selectors';
import { showNotification } from 'app/notifications/notifications';
import { showDone } from 'app/notifications/undo';
import BatchPost from 'app/post/BatchPost';
import PickSource from 'app/post/PickSource';
import * as post from 'app/post/Post.m.scss';
import Posted, { editLink } from 'app/post/Posted';
import {
  FieldKey,
  Form as Words,
  asDraft,
  blankForm,
  editField,
  fillForm,
  formFrom,
  hasOwnWords,
  makeBuild,
  problemsIn,
} from 'app/post/form';
import { DAILY_POSTS, useMyPosts } from 'app/post/my-posts';
import { PostState, Source, toSource } from 'app/post/source';
import {
  newer,
  nextVersion,
  sameBuild,
  sameGear,
  splitVersion,
  versionAfter,
} from 'app/post/version';
import { RemixCredit, useRemixChanges } from 'app/remix/Remix';
import { realChanges } from 'app/remix/remix';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import { getVersions } from 'app/versions/client';
import { SavedVersion } from 'app/versions/history';
import clsx from 'clsx';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { BuildCard } from './BuildsPage';
import * as styles from './Community.m.scss';
import Trap from './Trap';
import {
  communityOnline,
  getBuild,
  getMe,
  publishBuild,
  updateBuild,
  useDrafts,
  useSession,
} from './client';
import { toLoadout } from './share-loadout';
import { Build, modes } from './types';
import { youtube } from './video';

const autosaveKey = 'bm-build-form';
/** Boxes that are folded away until someone opens them */
const inMore: FieldKey[] = ['summary', 'tags', 'why', 'strengths', 'weaknesses', 'swaps', 'video'];

function unfinished(): Words {
  try {
    const saved = JSON.parse(localStorage.getItem(autosaveKey) ?? '{}') as Partial<Words>;
    return { ...blankForm, ...saved };
  } catch {
    return blankForm;
  }
}

const startedFrom = (source?: Source) =>
  !source
    ? 'the loadout'
    : !source.notes
      ? 'the gear in the loadout'
      : source.from === 'dim'
        ? 'the notes in that link'
        : 'your loadout notes';

/** New gear for a post that is already up. The words stay, the version goes up. */
const withNewGear = (form: Words, source: Source, posted: Build): Words => ({
  ...form,
  source,
  version: versionAfter(posted.version, splitVersion(source.name).version ?? ''),
});

/** The page for making a build: pick a loadout, say how to play it, post it. */
export default function EditBuild({ account }: { account: DestinyAccount }) {
  const { buildId } = useParams();
  const { key } = useLocation();
  const [params] = useSearchParams();
  const loaded = useLoadStores(account);
  const defs = useD2Definitions();
  const allItems = useSelector(allItemsSelector);
  const loadouts = useSelector(loadoutsSelector);
  const session = useSession();
  usePageTitle(buildId ? 'Edit build' : 'Post a build');

  if (!loaded || !defs) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }
  const shared = {
    defs,
    allItems,
    loadouts: loadouts.toSorted((a, b) => a.name.localeCompare(b.name)),
    author: { id: session?.user.id ?? '', name: session?.user.name ?? account.displayName },
  };
  return (
    <div className={clsx('dim-page', styles.page)}>
      {!buildId && params.has('many') ? (
        <BatchPost {...shared} />
      ) : (
        <Editor key={key} buildId={buildId} {...shared} />
      )}
    </div>
  );
}

function Editor({
  buildId,
  defs,
  allItems,
  loadouts,
  author,
}: {
  buildId?: string;
  defs: D2ManifestDefinitions;
  allItems: DimItem[];
  loadouts: Loadout[];
  author: Build['author'];
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [drafts, setDrafts] = useDrafts();
  const draft = drafts.find((d) => d.id === buildId);
  const { posts, left } = useMyPosts();
  // The draft this is saved as, so saving twice doesn't make two
  const draftId = useRef(draft?.id);

  // What to start with: a "Post this" button, a draft, or whatever was left unfinished
  const [start] = useState(() => {
    let incoming: Source | undefined;
    let problem = '';
    const state = location.state as PostState | null;
    const saved = loadouts.find((l) => l.id === params.get('from'));
    try {
      incoming =
        state?.source ??
        (state?.post
          ? toSource(defs, state.post, allItems, 'finder', state.mode)
          : saved && toSource(defs, saved, allItems, 'saved'));
    } catch (e) {
      problem = errorMessage(e);
    }
    if (buildId) {
      return { form: draft ? formFrom(draft) : blankForm, incoming, problem };
    }
    const old = unfinished();
    if (!incoming) {
      return { form: old, problem };
    }
    return !old.source || old.source.key === incoming.key
      ? { form: fillForm(defs, old, incoming), problem }
      : {
          form: fillForm(defs, blankForm, incoming),
          stash: hasOwnWords(old) ? old : undefined,
          problem,
        };
  });
  const [original, setOriginal] = useState<Build | undefined>(draft);
  const [form, setForm] = useState<Words>(start.form);
  const [error, setError] = useState(start.problem);
  const [creator, setCreator] = useState(!communityOnline);
  const [more, setMore] = useState(false);
  const [posted, setPosted] = useState<Build>();
  const [versions, setVersions] = useState<SavedVersion[]>([]);
  /** The note about this version, once they typed in it */
  const [changes, setChanges] = useState<string>();
  const store = useSelector(currentStoreSelector);

  useEffect(() => {
    if (communityOnline) {
      getMe()
        .then((me) => setCreator(Boolean(me?.creator)))
        .catch(() => setCreator(false));
    }
  }, []);

  // A build they were writing for other gear goes to drafts instead of being lost
  useEffect(() => {
    if (start.stash) {
      const d = asDraft(makeBuild(defs, start.stash, author), start.stash, `draft-${Date.now()}`);
      setDrafts([d, ...drafts.filter((x) => x.id !== d.id)]);
      showNotification({
        type: 'info',
        title: 'Your other build is in your drafts',
        body: `You hadn't finished ${d.title}, so it was saved.`,
      });
    }
    // Once, when the page opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fill the form when editing something that is already posted
  useEffect(() => {
    if (buildId && !draft && communityOnline) {
      getBuild(buildId)
        .then((b) => {
          setOriginal(b);
          const old = formFrom(b);
          setForm(start.incoming ? withNewGear(old, start.incoming, b) : old);
        })
        .catch((e) => setError(errorMessage(e)));
      // Editing works without it
      getVersions(buildId).then(setVersions, () => undefined);
    }
    // Only when opening a build, so typing is never overwritten
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildId]);

  // Keep an unfinished new build if the tab closes
  useEffect(() => {
    if (!buildId && !posted) {
      localStorage.setItem(autosaveKey, JSON.stringify(form));
    }
  }, [buildId, form, posted]);

  const { source } = form;
  const remix = original?.remix;
  const remixed = useMemo(
    () =>
      original?.remix && source
        ? { ...original, loadout: source.loadout, details: source.details }
        : original,
    [original, source],
  );
  const different = useRemixChanges(remix, remixed);
  const unchanged = Boolean(different && !realChanges(different).length);

  const queue = (params.get('next') ?? '')
    .split(',')
    .map((id) => drafts.find((d) => d.id === id))
    .filter((d) => d !== undefined);
  /** How many builds they picked to post in a row */
  const of = Number(params.get('of')) || 0;

  if (posted) {
    return <Posted build={posted} next={queue} of={of} />;
  }
  if (buildId && !original) {
    return error ? (
      <p className={styles.notice}>{error}</p>
    ) : (
      <ShowPageLoading message={t('Loading.Profile')} />
    );
  }

  const editingPosted = Boolean(original && !original.draft);
  const set = (key: FieldKey) => (e: { target: { value: string } }) =>
    setForm(editField(form, key, e.target.value));
  const pick = (loadout: Loadout, from: Source['from']) => {
    const source = toSource(defs, loadout, allItems, from);
    setError('');
    setForm(
      editingPosted
        ? withNewGear(form, source, original!)
        : remix
          ? { ...form, source }
          : fillForm(defs, form, source),
    );
  };
  const make = () => {
    const wish = loadouts.find((l) => l.id === form.wishlistId);
    return makeBuild(defs, form, author, original, wish && toSource(defs, wish, allItems, 'saved'));
  };
  const main = form.source ?? original;
  const preview: Build | undefined = main && {
    ...makeBuild(defs, form, author, original),
    title: form.title || 'Name your build',
    id: 'preview',
    created: 0,
    draft: true,
  };
  const version = form.version.trim() || '1.0';
  const newVersion = editingPosted && version !== original?.version;
  const newGear =
    preview && editingPosted && (Boolean(form.wishlistId) || !sameGear(preview, original!));
  const usedBefore = newVersion && versions.some((v) => v.version === version);
  // A note that is there already can be changed without a new version
  const oldNote = versions[0]?.version === original?.version ? versions[0]?.note : '';
  const note = changes ?? (newVersion ? '' : oldNote);
  // The same name and class as something they already posted
  const before = !editingPosted && main && sameBuild(form.title, main.classType, posts);

  const keepDraft = () => {
    const id = (draftId.current ??= `draft-${Date.now()}`);
    setDrafts([asDraft(make(), form, id, draft?.created), ...drafts.filter((x) => x.id !== id)]);
    localStorage.removeItem(autosaveKey);
    return id;
  };
  const saveDraft = () => {
    try {
      const id = keepDraft();
      showNotification({ type: 'success', title: 'Draft saved' });
      navigate(queue.length ? editLink(queue, of) : `../builds/${id}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const publish = async () => {
    setError('');
    if (!main) {
      throw new Error('Pick the gear for this build first. It is the first box at the top.');
    }
    const b = make();
    if (unchanged) {
      throw new Error('Change a weapon, a piece of armor, a mod or the subclass first.');
    }
    if (editingPosted) {
      await updateBuild(original!.id, {
        ...b,
        ...((newVersion || changes !== undefined) && { changes: note }),
      });
      navigate(`../builds/${original!.id}`);
      showDone('Your changes are up');
      return;
    }
    let id;
    try {
      ({ id } = await publishBuild(b));
    } catch (e) {
      if ((e as { status?: number }).status === 429) {
        keepDraft();
        throw Object.assign(new Error(`${errorMessage(e)} This one is saved in your drafts.`), {
          status: 429,
        });
      }
      throw e;
    }
    if (draftId.current) {
      setDrafts(drafts.filter((d) => d.id !== draftId.current));
    }
    localStorage.removeItem(autosaveKey);
    if (new URLSearchParams(window.location.search).has('challenge')) {
      navigate(`../challenge?enter=${id}`);
      showDone('Your build is posted. Now enter it.');
      return;
    }
    setPosted({ ...b, id, created: Date.now() });
    window.scrollTo(0, 0);
  };

  const missing = problemsIn(form);
  const parts: [name: string, done: boolean][] = [
    ['pick your gear', Boolean(main)],
    ...(remix ? [['change something in it', !unchanged] as [string, boolean]] : []),
    ['name it', !missing.title],
    ['say how to play it', !missing.howTo && !missing.confirmed],
    ['add one line about it', !missing.summary],
  ];
  const partsDone = parts.filter(([, done]) => done).length;

  const mark = (key: FieldKey) =>
    (form.auto as string[]).includes(key) && <span className={post.filled}>Filled in for you</span>;
  const field = (key: FieldKey, label: ReactNode, input: ReactNode) => (
    <label>
      <span>
        {label}
        {mark(key)}
      </span>
      {input}
    </label>
  );
  const area = (key: FieldKey, label: string, hint: string, max: number) =>
    field(
      key,
      label,
      <textarea
        name={key}
        className={key === 'howTo' ? post.tall : post.text}
        maxLength={max}
        placeholder={hint}
        value={form[key]}
        onChange={set(key)}
      />,
    );

  return (
    <>
      <div className={styles.titleRow}>
        <h1>{buildId ? (draft ? 'Check and post' : 'Edit build') : 'Post a build'}</h1>
        {!buildId && loadouts.length > 1 && (
          <Link className="dim-button" to="../builds/new?many">
            Post several
          </Link>
        )}
        {queue.length > 0 && (
          <Link className="dim-button" to={editLink(queue, of)}>
            Skip for now ({queue.length} more)
          </Link>
        )}
      </div>
      {of > 1 && (
        <Progress
          now={of - queue.length - 1}
          max={of}
          label={`Build ${of - queue.length} of ${of}`}
        />
      )}
      {left === 0 && !editingPosted && (
        <p className={styles.notice}>
          You&apos;ve posted {DAILY_POSTS} builds in the last day, which is the limit. Save this as
          a draft and post it tomorrow.
        </p>
      )}
      {preview && (
        <div className={post.preview}>
          <span className={styles.dim}>What people will see in the list</span>
          <div inert>
            <BuildCard build={preview} onVote={() => undefined} />
          </div>
        </div>
      )}
      {!editingPosted && (
        <Progress
          now={partsDone}
          max={parts.length}
          label={
            partsDone === parts.length
              ? 'Ready to post'
              : `${partsDone} of ${parts.length} done. Next: ${parts.find(([, done]) => !done)![0]}`
          }
        />
      )}
      <Form
        className={styles.form}
        check={() => (communityOnline ? problemsIn(form) : {})}
        onSend={communityOnline ? publish : saveDraft}
      >
        <Trap />
        <PickSource
          loadouts={loadouts}
          wearing={store && (() => newLoadoutFromEquipped('', store))}
          source={form.source}
          editing={Boolean(original)}
          onPick={pick}
        />
        {remix && remixed && preview && (
          <RemixCredit remix={remix} is={remixed}>
            <p>
              It&apos;s still the same as the original. Change a weapon, a piece of armor, a mod or
              the subclass, then you can post it.
            </p>
            {store && (
              <button
                type="button"
                className="dim-button"
                onClick={() =>
                  editLoadout(toLoadout(preview, preview.loadout, preview.title), store.id, {
                    fromExternal: true,
                  })
                }
              >
                Change its gear
              </button>
            )}
            <p className={styles.dim}>
              Save it as a loadout there, then pick that loadout above. Any loadout of yours works
              too.
            </p>
          </RemixCredit>
        )}
        {before && (
          <div className={styles.notice}>
            <p>
              {newer(form.version, before.version)
                ? `You already posted ${before.title} ${before.version}. This goes up as a separate build with its own votes and comments.`
                : `You already posted ${before.title} ${before.version}. Give this one a newer version, or update the post you have.`}
            </p>
            <div className={styles.row}>
              {!newer(form.version, before.version) && (
                <button
                  type="button"
                  className="dim-button"
                  onClick={() => setForm(editField(form, 'version', nextVersion(before.version)))}
                >
                  Make it {nextVersion(before.version)}
                </button>
              )}
              {form.source && (
                <Link
                  className="dim-button"
                  to={`../builds/${before.id}/edit`}
                  state={{ source: form.source } satisfies PostState}
                  onClick={() => localStorage.removeItem(autosaveKey)}
                >
                  Update the {before.version} post and keep its votes
                </Link>
              )}
            </div>
          </div>
        )}
        <div className={styles.formRow}>
          {field(
            'title',
            'Build name',
            <input name="title" maxLength={60} value={form.title} onChange={set('title')} />,
          )}
          {field(
            'version',
            'Version',
            <input name="version" maxLength={10} value={form.version} onChange={set('version')} />,
          )}
          {field(
            'mode',
            'Activity',
            <select name="mode" value={form.mode} onChange={set('mode')}>
              {modes.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>,
          )}
        </div>
        {newGear && !newVersion && (
          <div className={styles.notice}>
            <p>
              The gear changed, but this is still version {version}. Matches with the old and new
              gear will count together, and people won&apos;t see what changed.
            </p>
            <button
              type="button"
              className="dim-button"
              onClick={() => setForm(editField(form, 'version', nextVersion(version)))}
            >
              Make it {nextVersion(version)}
            </button>
          </div>
        )}
        {usedBefore && (
          <p className={styles.notice}>
            You used {version} before. The old one stays in the history, but their matches count
            together.
          </p>
        )}
        {(newVersion || (editingPosted && (versions.length > 1 || Boolean(oldNote)))) && (
          <label>
            <span>What changed in {version}? (optional)</span>
            <textarea
              name="changes"
              className={post.text}
              maxLength={300}
              placeholder="Swapped the shotgun for a sniper, because small maps are easier now"
              value={note}
              onChange={(e) => setChanges(e.target.value)}
            />
            <span className={styles.dim}>
              It shows on the build&apos;s page. Item swaps are listed there by themselves.
            </span>
          </label>
        )}
        {area(
          'howTo',
          'How to play it',
          'How you start a fight, when you use your Super, what you do when someone rushes you',
          6000,
        )}
        {form.auto.includes('howTo') && (
          <div className={styles.notice}>
            <p>
              {remix
                ? 'This is what the original says.'
                : `This is a starting point from ${startedFrom(form.source)}.`}{' '}
              Put it in your own words. Good things to add: how you start a fight, when you use your
              Super and what you do when someone rushes you.
            </p>
            <label className={post.check}>
              <input
                type="checkbox"
                name="confirmed"
                checked={form.confirmed}
                onChange={(e) => setForm({ ...form, confirmed: e.target.checked })}
              />
              <span>I read it and it&apos;s right as it is</span>
            </label>
          </div>
        )}
        <details className={post.more} open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
          <summary>
            More details
            {form.auto.some((k) => (inMore as string[]).includes(k)) && (
              <span className={post.filled}>Filled in for you</span>
            )}
          </summary>
          <div className={post.moreBody}>
            {field(
              'summary',
              'One line about it',
              <input
                name="summary"
                maxLength={240}
                placeholder="What it does"
                value={form.summary}
                onChange={set('summary')}
              />,
            )}
            {field(
              'tags',
              'Tags, separated by commas (up to 6)',
              <input
                name="tags"
                maxLength={160}
                placeholder="Solar, Invis, Solo"
                value={form.tags}
                onChange={set('tags')}
              />,
            )}
            {area('why', 'Why it works (optional)', 'What feeds into what', 3000)}
            <div className={styles.formRow}>
              {area('strengths', 'Strengths (optional)', 'One per line', 800)}
              {area('weaknesses', 'Weaknesses (optional)', 'One per line', 800)}
            </div>
            {area('swaps', 'Swaps (optional)', "What to use if you don't have something", 2000)}
            <label>
              <span>Wishlist version (optional)</span>
              <select
                name="wishlist"
                value={form.wishlistId}
                onChange={(e) => setForm({ ...form, wishlistId: e.target.value })}
              >
                <option value="">{original?.wishlist ? 'Keep the one it has' : 'None'}</option>
                {original?.wishlist && <option value="none">Remove it</option>}
                {loadouts.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>YouTube link (optional)</span>
              <input
                type="url"
                name="video"
                maxLength={200}
                placeholder="A video or a Short"
                disabled={!creator && !form.video}
                value={form.video}
                onChange={set('video')}
              />
              <span className={styles.dim}>
                {creator
                  ? 'It plays right on your build page and in the scroll feed.'
                  : 'Videos are for creators. The site owner can turn this on for your account.'}
              </span>
            </label>
            {form.video && !youtube(form.video) && (
              <p className={styles.notice}>
                That doesn&apos;t look like a YouTube video link, so it won&apos;t play on the page.
              </p>
            )}
          </div>
        </details>
        {error && (
          <p className={styles.notice} role="alert">
            {error}
          </p>
        )}
        <div className={styles.row}>
          {communityOnline && (
            <Send className={styles.primary} busy={editingPosted ? 'Saving…' : 'Posting…'}>
              {editingPosted ? 'Save changes' : 'Post build'}
            </Send>
          )}
          {!editingPosted && (
            <button
              type={communityOnline ? 'button' : 'submit'}
              className={clsx('dim-button', !communityOnline && styles.primary)}
              onClick={communityOnline ? saveDraft : undefined}
            >
              Save draft
            </button>
          )}
          <Link className="dim-button" to={buildId ? `../builds/${buildId}` : '../builds'}>
            Cancel
          </Link>
        </div>
        <p className={styles.dim}>
          People see the items, perks and mods, not anything else in your account.
        </p>
      </Form>
    </>
  );
}
