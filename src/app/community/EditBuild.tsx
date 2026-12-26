/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import { allItemsSelector } from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import { loadoutsSelector } from 'app/loadout/loadouts-selector';
import { useD2Definitions } from 'app/manifest/selectors';
import { showNotification } from 'app/notifications/notifications';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router';
import * as styles from './Community.m.scss';
import { complain } from './VoteBox';
import {
  communityOnline,
  getBuild,
  getMe,
  publishBuild,
  updateBuild,
  useDrafts,
  useSession,
} from './client';
import { previewOf, shareLoadout } from './share-loadout';
import { Build, Mode, modes } from './types';
import { youtube } from './video';

const blank = {
  title: '',
  version: '1.0',
  mode: 'PvP' as Mode,
  tags: '',
  summary: '',
  howTo: '',
  why: '',
  strengths: '',
  weaknesses: '',
  swaps: '',
  video: '',
  loadoutId: '',
  wishlistId: '',
};
type Form = typeof blank;
const autosaveKey = 'bm-build-form';

/** The page for making a build: pick a loadout, explain it, post it. */
export default function EditBuild({ account }: { account: DestinyAccount }) {
  const { buildId } = useParams();
  const navigate = useNavigate();
  const loaded = useLoadStores(account);
  const defs = useD2Definitions();
  const allItems = useSelector(allItemsSelector);
  const loadouts = useSelector(loadoutsSelector);
  const session = useSession();
  const [drafts, setDrafts] = useDrafts();
  const draft = drafts.find((d) => d.id === buildId);
  const [original, setOriginal] = useState<Build>();
  const [form, setForm] = useState<Form>(() => {
    if (!buildId) {
      try {
        return { ...blank, ...(JSON.parse(localStorage.getItem(autosaveKey) ?? '{}') as Form) };
      } catch {}
    }
    return blank;
  });
  const [error, setError] = useState('');
  const [creator, setCreator] = useState(!communityOnline);
  const [busy, setBusy] = useState(false);
  usePageTitle(buildId ? 'Edit build' : 'Post a build');

  useEffect(() => {
    if (communityOnline) {
      getMe()
        .then((me) => setCreator(Boolean(me?.creator)))
        .catch(() => setCreator(false));
    }
  }, []);

  // Fill the form when editing
  useEffect(() => {
    if (!buildId) {
      return;
    }
    const fill = (b: Build) => {
      setOriginal(b);
      setForm({
        ...blank,
        title: b.title,
        version: b.version,
        mode: b.mode,
        tags: b.tags.join(', '),
        summary: b.summary,
        howTo: b.howTo,
        why: b.why ?? '',
        strengths: b.strengths ?? '',
        weaknesses: b.weaknesses ?? '',
        swaps: b.swaps ?? '',
        video: b.video ?? '',
      });
    };
    if (draft) {
      fill(draft);
    } else if (communityOnline) {
      getBuild(buildId)
        .then(fill)
        .catch((e) => setError(errorMessage(e)));
    }
    // Only when opening a different build, so typing is never overwritten
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildId]);

  // Keep an unfinished new build if the tab closes
  useEffect(() => {
    if (!buildId) {
      localStorage.setItem(autosaveKey, JSON.stringify(form));
    }
  }, [buildId, form]);

  if (!loaded || !defs || (buildId && !original && !error)) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const set = (key: keyof Form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [key]: e.target.value });
  const sorted = loadouts.toSorted((a, b) => a.name.localeCompare(b.name));

  const make = (): Omit<Build, 'id' | 'created'> & { itemNames: string } => {
    const main = sorted.find((l) => l.id === form.loadoutId);
    const wish = sorted.find((l) => l.id === form.wishlistId);
    const m = main && shareLoadout(defs, main, allItems);
    const w = wish && shareLoadout(defs, wish, allItems);
    if (!m && !original) {
      throw new Error('Pick the loadout for this build first.');
    }
    const preview = previewOf(defs, m?.loadout ?? original!.loadout);
    return {
      title: form.title.trim(),
      version: form.version.trim() || '1.0',
      mode: form.mode,
      classType: main?.classType ?? original!.classType,
      tags: form.tags
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 6),
      summary: form.summary.trim(),
      howTo: form.howTo.trim(),
      why: form.why.trim(),
      strengths: form.strengths.trim(),
      weaknesses: form.weaknesses.trim(),
      swaps: form.swaps.trim(),
      video: form.video.trim(),
      loadout: m?.loadout ?? original!.loadout,
      details: m?.details ?? original!.details,
      wishlist: form.wishlistId === 'none' ? undefined : (w?.loadout ?? original?.wishlist),
      wishlistDetails:
        form.wishlistId === 'none' ? undefined : (w?.details ?? original?.wishlistDetails),
      gear: preview.gear,
      preview: preview.preview,
      itemNames: preview.gear.join(' '),
      updated: Date.now(),
      author: { id: session?.user.id ?? '', name: session?.user.name ?? account.displayName },
      up: 0,
      down: 0,
      fun: 0,
      comments: 0,
      myVote: 0,
      myFun: false,
    };
  };

  const saveDraft = () => {
    try {
      const b = make();
      const id = draft?.id ?? `draft-${Date.now()}`;
      const d: Build = { ...b, id, created: draft?.created ?? Date.now(), draft: true };
      setDrafts([d, ...drafts.filter((x) => x.id !== id)]);
      localStorage.removeItem(autosaveKey);
      showNotification({ type: 'success', title: 'Draft saved' });
      navigate(`../builds/${id}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const publish = async () => {
    setBusy(true);
    setError('');
    try {
      const b = make();
      const { id } =
        original && !original.draft ? await updateBuild(original.id, b) : await publishBuild(b);
      if (draft) {
        setDrafts(drafts.filter((d) => d.id !== draft.id));
      }
      localStorage.removeItem(autosaveKey);
      navigate(
        new URLSearchParams(window.location.search).has('challenge')
          ? `../challenge?enter=${id}`
          : `../builds/${id}`,
      );
    } catch (e) {
      setError(errorMessage(e));
      complain(e);
    } finally {
      setBusy(false);
    }
  };

  const area = (key: keyof Form, label: string, hint: string, max: number, required = false) => (
    <label>
      <span>
        {label}
        {required ? '' : ' (optional)'}
      </span>
      <textarea
        rows={key === 'howTo' ? 7 : 3}
        maxLength={max}
        placeholder={hint}
        required={required}
        value={form[key]}
        onChange={set(key)}
      />
    </label>
  );
  const editingPosted = Boolean(original && !original.draft);

  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>{buildId ? 'Edit build' : 'Post a build'}</h1>
      <p>
        Make the loadout first on the <Link to="../loadouts">Loadouts page</Link>, then pick it
        here. People see the items, perks and mods, not anything else in your account.
      </p>
      {loadouts.length === 0 && !original && (
        <p className={styles.notice}>
          You don&apos;t have any saved loadouts yet. <Link to="../loadouts">Make one first</Link>.
        </p>
      )}
      {error && <p className={styles.notice}>{error}</p>}
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          if (communityOnline) {
            publish();
          } else {
            saveDraft();
          }
        }}
      >
        <div className={styles.formRow}>
          <label>
            <span>Main loadout</span>
            <select required={!original} value={form.loadoutId} onChange={set('loadoutId')}>
              <option value="">{original ? 'Keep the one it has' : 'Pick a loadout'}</option>
              {sorted.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Wishlist version (optional)</span>
            <select value={form.wishlistId} onChange={set('wishlistId')}>
              <option value="">{original?.wishlist ? 'Keep the one it has' : 'None'}</option>
              {original?.wishlist && <option value="none">Remove it</option>}
              {sorted.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className={styles.formRow}>
          <label>
            <span>Build name</span>
            <input required maxLength={60} value={form.title} onChange={set('title')} />
          </label>
          <label>
            <span>Version</span>
            <input maxLength={10} value={form.version} onChange={set('version')} />
          </label>
          <label>
            <span>Activity</span>
            <select value={form.mode} onChange={set('mode')}>
              {modes.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          <span>One line about it</span>
          <input
            required
            maxLength={240}
            placeholder="What makes it good or fun"
            value={form.summary}
            onChange={set('summary')}
          />
        </label>
        <label>
          <span>Tags, separated by commas (optional)</span>
          <input
            maxLength={140}
            placeholder="Solar, Invis, Solo"
            value={form.tags}
            onChange={set('tags')}
          />
        </label>
        {area('howTo', 'How to play it', 'The loop, step by step', 6000, true)}
        {area('why', 'Why it works', 'What feeds into what', 3000)}
        <div className={styles.formRow}>
          {area('strengths', 'Strengths', 'One per line', 800)}
          {area('weaknesses', 'Weaknesses', 'One per line', 800)}
        </div>
        {area('swaps', 'Swaps', "What to use if you don't have something", 2000)}
        <label>
          <span>YouTube link (optional)</span>
          <input
            type="url"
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
        <div className={styles.row}>
          {communityOnline && (
            <button type="submit" disabled={busy} className={clsx('dim-button', styles.primary)}>
              {editingPosted ? 'Save changes' : 'Post build'}
            </button>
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
      </form>
    </div>
  );
}
