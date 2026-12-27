/* eslint css-modules/no-unused-class: off -- the community pages share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import WornTitle from 'app/badges/WornTitle';
import BeatScore from 'app/beat/BeatScore';
import { Marks } from 'app/challenge/Marks';
import { featureBuild } from 'app/challenge/client';
import BungieImage from 'app/dim-ui/BungieImage';
import CopyButton from 'app/dim-ui/CopyButton';
import ExternalLink from 'app/dim-ui/ExternalLink';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { Problem } from 'app/dim-ui/State';
import useConfirm from 'app/dim-ui/useConfirm';
import { useCrouch } from 'app/extras/useCrouch';
import Form, { Send } from 'app/forms/Form';
import { t } from 'app/i18next-t';
import { allItemsSelector, currentStoreSelector } from 'app/inventory/selectors';
import AskBeginner from 'app/learn/AskBeginner';
import BeginnerBox from 'app/learn/BeginnerBox';
import Words, { Meaning } from 'app/learn/Words';
import { editLoadout } from 'app/loadout-drawer/loadout-events';
import { showNotification } from 'app/notifications/notifications';
import { showDone, showUndo } from 'app/notifications/undo';
import { RemixButton, RemixCredit, RemixList } from 'app/remix/Remix';
import BuildResults from 'app/results/BuildResults';
import { shortStats } from 'app/results/stats';
import NotFound from 'app/shell/NotFound';
import { usePrintOnePage } from 'app/shell/print-page';
import { itemsIn, usePageReady } from 'app/sign-in/page-ready';
import { askToSignIn$ } from 'app/sign-in/sign-in';
import { WatchButton } from 'app/traffic/Watch';
import { countBuildView } from 'app/traffic/visit';
import { lazyWithRetry as lazy } from 'app/utils/chunk-load';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import VersionHistory from 'app/versions/VersionHistory';
import { mergeWishlist, ownState, useWishlist } from 'app/wishlist-tab/wishlist';
import clsx from 'clsx';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router';
import { classNames } from './BuildsPage';
import Comments from './Comments';
import * as styles from './Community.m.scss';
import ItemCard from './ItemCard';
import OwnMeter from './OwnMeter';
import VideoEmbed from './VideoEmbed';
import VoteBox, { complain } from './VoteBox';
import {
  banUser,
  communityOnline,
  deleteBuild,
  getBuild,
  hideBuild,
  report,
  setCreator,
  useDrafts,
  useSession,
} from './client';
import { buildLink, dimLink, videoCredit } from './links';
import { buildArt, buildColor } from './look';
import { armorBuckets, bucketOf, toLoadout, weaponBuckets } from './share-loadout';
import { Build } from './types';
import { youtube } from './video';

// Most visits never open these
const HowToGet = lazy(
  () => import(/* webpackChunkName: "how-to-get" */ 'app/wishlist-tab/HowToGet'),
);
const ShareCard = lazy(
  () => import(/* webpackChunkName: "share-card" */ 'app/share-card/ShareCard'),
);

/** Drafts have no page to go to. */
function AuthorLink({ build }: { build: Build }) {
  return build.draft || !build.author.id ? (
    <>{build.author.name}</>
  ) : (
    <Link to={`../creators/${build.author.id}`}>{build.author.name}</Link>
  );
}

export default function BuildPage({ account }: { account?: DestinyAccount }) {
  const { buildId = '' } = useParams();
  const navigate = useNavigate();
  const store = useSelector(currentStoreSelector);
  const allItems = useSelector(allItemsSelector);
  const session = useSession();
  const [drafts, setDrafts] = useDrafts();
  const [wishlist, setWishlist] = useWishlist();
  const [remote, setRemote] = useState<Build>();
  const [error, setError] = useState('');
  const [gone, setGone] = useState(false);
  const [wish, setWish] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [open, setOpen] = useState<number>();
  const [more, setMore] = useState(false);
  const [reason, setReason] = useState<string>();
  const [dialog, confirm] = useConfirm();

  const local = drafts.find((b) => b.id === buildId);
  const build = local ?? remote;
  const defs = usePageReady(account, 'items', build ? itemsIn(build) : []);
  usePageTitle(build?.title ?? 'Build');
  usePrintOnePage();
  const heading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(() => {
    setError('');
    setGone(false);
    if (!local && communityOnline) {
      getBuild(buildId)
        .then((b) => {
          setRemote(b);
          countBuildView(b.id);
        })
        .catch((e) =>
          (e as { status?: number }).status === 404 ? setGone(true) : setError(errorMessage(e)),
        );
    }
  }, [buildId, local]);
  useEffect(load, [load]);

  useCrouch(heading, Boolean(defs && build));

  if (gone || (!local && !communityOnline)) {
    return (
      <NotFound title="That build isn't here anymore">
        It was deleted or hidden, or the link has a typo.
      </NotFound>
    );
  }
  if (error) {
    return (
      <div className={clsx('dim-page', styles.page)}>
        <h1>The build didn&apos;t load</h1>
        <Problem onRetry={load}>{error}</Problem>
        <Link to="../builds">All builds</Link>
      </div>
    );
  }
  if (!defs || (account && !store) || !build) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  const shared = wish && build.wishlist ? build.wishlist : build.loadout;
  const rolls = wish && build.wishlist ? (build.wishlistDetails ?? {}) : build.details;
  const perkName = (h: number) => defs.InventoryItem.getOptional(h)?.displayProperties.name ?? '';
  const pick = (buckets: number[]) =>
    buckets
      .map((b) => shared.equipped.find((i) => bucketOf(defs, i.hash) === b)?.hash)
      .filter((h) => h !== undefined);
  const weapons = pick(weaponBuckets);
  const armor = pick(armorBuckets);
  const own = (h: number) => account && ownState(h, rolls[h] ?? {}, allItems, perkName);
  const missing = [...weapons, ...armor].filter((h) => own(h) !== 'have');
  // Some you may have, just not with these perks
  const otherRolls = missing.filter((h) => own(h) !== 'none').length;
  const wishlistLabel =
    otherRolls === missing.length
      ? `Add ${otherRolls} better roll${otherRolls === 1 ? '' : 's'} to wishlist`
      : `Add ${missing.length} ${otherRolls ? 'items' : 'missing'} to wishlist`;
  const subclass = shared.equipped.find(
    (i) => ![...weapons, ...armor].includes(i.hash) && defs.InventoryItem.getOptional(i.hash),
  );
  const modCounts = new Map<number, number>();
  for (const m of shared.mods) {
    modCounts.set(m, (modCounts.get(m) ?? 0) + 1);
  }
  const mine = Boolean(
    account && session && build.author.id && session.user.id === build.author.id,
  );
  const video = youtube(build.video);
  const art = buildArt(defs, build);
  const name = wish ? `${build.title} Wishlist` : `${build.title} ${build.version}`;

  const saveToWishlist = () => {
    if (!missing.length) {
      showNotification({ type: 'success', title: 'You already have everything in this build' });
      return;
    }
    setWishlist(
      mergeWishlist(
        wishlist,
        missing.map((hash) => ({
          hash,
          ...rolls[hash],
          from: { id: build.id, title: build.title },
          added: Date.now(),
        })),
      ),
    );
    showNotification({
      type: 'success',
      title: `Added ${missing.length} item${missing.length === 1 ? '' : 's'} to your wishlist`,
    });
  };
  const remove = async () => {
    if (build.draft) {
      const rest = drafts.filter((d) => d.id !== build.id);
      setDrafts(rest);
      navigate('../builds');
      showUndo(`${build.title} was deleted`, () => setDrafts([build, ...rest]));
      return;
    }
    if (
      !(await confirm(
        `Delete ${build.title}? Its votes and comments go too. This can't be undone.`,
      ))
    ) {
      return;
    }
    try {
      await deleteBuild(build.id);
      navigate('../builds');
      showDone(`${build.title} was deleted`);
    } catch (e) {
      complain(e);
    }
  };
  /** Owner tools that can be put back right away, so they don't ask first */
  const admin = async (done: string, fn: () => Promise<unknown>, undo: () => Promise<unknown>) => {
    const run = async (job: () => Promise<unknown>) => {
      try {
        await job();
        setRemote(await getBuild(build.id));
        return true;
      } catch (e) {
        complain(e);
        return false;
      }
    };
    if (await run(fn)) {
      showUndo(done, () => run(undo));
    }
  };
  const plug = (hash: number, count = 1) => {
    const d = defs.InventoryItem.getOptional(hash)?.displayProperties;
    return (
      d?.name && (
        <Meaning
          key={hash}
          className={styles.plug}
          title={d.name}
          meaning={
            d.description.replace(/\[[^\]]{1,24}\]\s*/g, '') ||
            'Bungie has no description for this one.'
          }
        >
          {d.hasIcon && <BungieImage src={d.icon} height={36} width={36} alt="" />}
          {d.name}
          {count > 1 && ` x${count}`}
        </Meaning>
      )
    );
  };
  const section = (title: string, body?: string) =>
    body && (
      <section>
        <h2>{title}</h2>
        <p className={styles.prose}>
          <Words text={body} />
        </p>
      </section>
    );
  const loading = shared.equipped.some((i) => defs.isLoading?.(i.hash));
  const cards = (title: string, hashes: number[], spots: number) =>
    loading ? (
      <section>
        <h2>{title}</h2>
        <div className={styles.items}>
          {Array.from({ length: spots }, (_, i) => (
            <div key={i} className={clsx(styles.item, styles.waiting)} />
          ))}
        </div>
      </section>
    ) : (
      hashes.length > 0 && (
        <section>
          <h2>{title}</h2>
          <div className={styles.items}>
            {hashes.map((h) => (
              <ItemCard
                key={h}
                hash={h}
                roll={rolls[h] ?? {}}
                own={own(h)}
                onClick={() => setOpen(h)}
              />
            ))}
          </div>
        </section>
      )
    );

  return (
    <div className={clsx('dim-page', styles.page)} data-print="page">
      {dialog}
      <Link data-print="no" to="../builds">
        All builds
      </Link>
      <div
        className={styles.hero}
        style={{ '--build': buildColor(defs, build) } as React.CSSProperties}
      >
        <div className={styles.art}>
          {art && (
            <BungieImage
              src={art}
              alt=""
              width={1920}
              height={1080}
              loading="eager"
              fetchPriority="high"
            />
          )}
        </div>
        <VoteBox build={build} wide onChange={(v) => setRemote({ ...build, ...v })} />
        <div>
          <h1 ref={heading}>{name}</h1>
          <p>
            <Words text={build.summary} />
          </p>
          <span className={styles.tags}>
            {[build.mode, classNames[build.classType], ...build.tags].map((x) => (
              <span key={x}>
                <Words text={x} />
              </span>
            ))}
            <Marks build={build} />
          </span>
          <p className={styles.dim}>
            by <AuthorLink build={build} /> <WornTitle title={build.author.title} />
            {build.author.creator && ' (creator)'}, updated{' '}
            <time dateTime={new Date(build.updated).toISOString()}>
              {new Date(build.updated).toLocaleDateString()}
            </time>
          </p>
          {shortStats(build) && <p className={styles.record}>{shortStats(build)}</p>}
          {account && (
            <OwnMeter
              of={weapons.length + armor.length}
              have={[...weapons, ...armor].filter((h) => own(h) !== 'none').length}
              otherRolls={account && otherRolls}
            />
          )}
        </div>
      </div>
      {build.hidden && (
        <p className={styles.notice}>This build is hidden because people reported it.</p>
      )}
      {build.remix && <RemixCredit remix={build.remix} is={build} />}
      {build.wishlist && (
        <div className={styles.row} role="group" aria-label="Version">
          <button
            type="button"
            aria-pressed={!wish}
            className={clsx('dim-button', { selected: !wish })}
            onClick={() => setWish(false)}
          >
            Main {build.version}
          </button>
          <button
            type="button"
            aria-pressed={wish}
            className={clsx('dim-button', { selected: wish })}
            onClick={() => setWish(true)}
          >
            Wishlist
          </button>
        </div>
      )}
      <div className={styles.row}>
        <button
          type="button"
          className={clsx('dim-button', styles.primary)}
          onClick={() =>
            store
              ? editLoadout(toLoadout(build, shared, name), store.id, { fromExternal: true })
              : askToSignIn$.next('save and equip builds')
          }
        >
          {account ? 'Save as loadout' : 'Save and equip'}
        </button>
        {account && missing.length > 0 && (
          <button type="button" className="dim-button" onClick={saveToWishlist}>
            {wishlistLabel}
          </button>
        )}
        {!build.draft && communityOnline && <RemixButton build={build} />}
        <button type="button" className="dim-button" onClick={() => setSharing(true)}>
          Share
        </button>
        {(mine || build.draft) && (
          <Link className="dim-button" to={`../builds/${build.id}/edit`}>
            {build.draft && communityOnline ? 'Edit or post' : 'Edit'}
          </Link>
        )}
        <button
          type="button"
          className={clsx('dim-button', { selected: more })}
          aria-expanded={more}
          onClick={() => setMore(!more)}
        >
          {more ? 'Less' : 'More'}
        </button>
      </div>
      {more && (
        <div className={styles.moreRow} role="group" aria-label="More for this build">
          <CopyButton text={() => dimLink(build, shared, name)}>Copy DIM link</CopyButton>
          {!build.draft && (
            <CopyButton
              text={videoCredit(build)}
              label="Copy a credit line for a video description"
            >
              Copy video credit
            </CopyButton>
          )}
          <button type="button" className="dim-button" onClick={() => window.print()}>
            Print
          </button>
          <Link className="dim-button" to={`../show/${build.id}${wish ? '?wishlist=1' : ''}`}>
            Recording view
          </Link>
          <Link className="dim-button" to={`../thumbnail/${build.id}${wish ? '?wishlist=1' : ''}`}>
            Make a thumbnail
          </Link>
          {account && (
            <Link className="dim-button" to={`../matches?build=${build.id}`}>
              Test it
            </Link>
          )}
          {(mine || build.draft || (account && session?.user.admin)) && (
            <button type="button" className="dim-button" onClick={remove}>
              Delete
            </button>
          )}
          {account && session?.user.admin && remote && (
            <>
              <button
                type="button"
                className="dim-button"
                onClick={() =>
                  admin(
                    build.hidden ? 'Everyone can see it again' : 'The build is hidden',
                    () => hideBuild(build.id, !build.hidden),
                    () => hideBuild(build.id, Boolean(build.hidden)),
                  )
                }
              >
                {build.hidden ? 'Unhide' : 'Hide'}
              </button>
              {!build.hidden && (
                <button
                  type="button"
                  className="dim-button"
                  onClick={() =>
                    admin(
                      build.featured ? 'It is no longer featured' : 'The build is featured',
                      () => featureBuild(build.id, !build.featured),
                      () => featureBuild(build.id, Boolean(build.featured)),
                    )
                  }
                >
                  {build.featured ? 'Stop featuring' : 'Feature'}
                </button>
              )}
              {!mine && (
                <button
                  type="button"
                  className="dim-button"
                  onClick={() =>
                    admin(
                      build.author.creator
                        ? `${build.author.name} can't add videos anymore`
                        : `${build.author.name} can add videos now`,
                      () => setCreator(build.author.id, !build.author.creator),
                      () => setCreator(build.author.id, Boolean(build.author.creator)),
                    )
                  }
                >
                  {build.author.creator ? 'Remove creator' : 'Make creator'}
                </button>
              )}
              {!mine && (
                <button
                  type="button"
                  className="dim-button"
                  onClick={async () => {
                    if (
                      await confirm(
                        `Ban ${build.author.name} and hide everything they posted? Votes they gave are taken back.`,
                      )
                    ) {
                      try {
                        await banUser(build.author.id);
                        setRemote(await getBuild(build.id));
                      } catch (e) {
                        complain(e);
                      }
                    }
                  }}
                >
                  Ban author
                </button>
              )}
            </>
          )}
        </div>
      )}
      {video && (
        <div data-print="no">
          <VideoEmbed video={video} title={build.title} />
          <WatchButton id={video.id} />
        </div>
      )}
      {build.beginner && !wish && (
        <BeginnerBox
          build={build}
          gear={[...weapons, ...armor]}
          missing={account && [...weapons, ...armor].filter((h) => own(h) === 'none')}
        />
      )}
      {mine && remote && !wish && (
        <AskBeginner
          key={`beginner-${build.id}`}
          build={build}
          gear={[...weapons, ...armor]}
          onChange={load}
        />
      )}
      {cards('Weapons', weapons, 3)}
      <div className={styles.guide}>{section('How to play it', build.howTo)}</div>
      {cards('Armor', armor, 5)}
      {subclass && (
        <section>
          <h2>{defs.InventoryItem.get(subclass.hash).displayProperties.name}</h2>
          <div className={styles.plugs}>
            {Object.values(subclass.socketOverrides ?? {}).map((h) => plug(h))}
          </div>
        </section>
      )}
      {modCounts.size > 0 && (
        <section>
          <h2>Mods</h2>
          <div className={styles.plugs}>{[...modCounts].map(([h, n]) => plug(h, n))}</div>
        </section>
      )}
      <div className={styles.guide}>
        {section('Why it works', build.why)}
        {section('Strengths', build.strengths)}
        {section('Weaknesses', build.weaknesses)}
        {section('Swaps', build.swaps)}
        {build.video?.startsWith('https://') && !video && (
          <section>
            <h2>Video</h2>
            <ExternalLink href={build.video}>{build.video}</ExternalLink>
          </section>
        )}
      </div>
      {remote && communityOnline && !build.draft && (
        <div data-print="no">
          <BeatScore key={`beat-${build.id}`} build={build} account={account} />
          <BuildResults key={build.id} build={build} account={account} />
          <VersionHistory key={`versions-${build.id}`} build={build} />
          {build.remixes && <RemixList remixes={build.remixes} />}
        </div>
      )}
      <p className={styles.printed}>{buildLink(build)}</p>
      {remote && communityOnline && (
        <>
          <Comments build={build} onCount={(comments) => setRemote({ ...build, comments })} />
          {!mine &&
            (reason === undefined ? (
              <button
                type="button"
                data-print="no"
                className={styles.linkButton}
                onClick={() => setReason('')}
              >
                Report this build
              </button>
            ) : (
              <Form
                className={styles.why}
                onSend={async () => {
                  await report('build', build.id, reason);
                  setReason(undefined);
                  showDone('Thanks. The owner will look at it.');
                }}
              >
                <label>
                  <input
                    name="reason"
                    aria-label="What's wrong with it"
                    placeholder="What's wrong with it?"
                    data-missing="Say what is wrong with it."
                    maxLength={300}
                    required
                    autoFocus
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <Send busy="Sending…">Send report</Send>
                <button type="button" className="dim-button" onClick={() => setReason(undefined)}>
                  Cancel
                </button>
              </Form>
            ))}
        </>
      )}
      <Suspense fallback={null}>
        {sharing && (
          <ShareCard
            build={build}
            shared={shared}
            wishlist={shared === build.wishlist}
            onClose={() => setSharing(false)}
          />
        )}
        {open !== undefined && (
          <HowToGet
            account={account}
            hash={open}
            roll={rolls[open] ?? {}}
            from={{ id: build.id, title: build.title }}
            onClose={() => setOpen(undefined)}
          />
        )}
      </Suspense>
    </div>
  );
}
