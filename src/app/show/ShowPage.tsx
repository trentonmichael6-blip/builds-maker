/* eslint css-modules/no-unused-class: off -- shares its stylesheet with Scenes */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { communityOnline, getBuild, useDrafts } from 'app/community/client';
import { buildArt, buildColor } from 'app/community/look';
import { Build } from 'app/community/types';
import { bungieNetPath } from 'app/dim-ui/BungieImage';
import { Hotkey } from 'app/hotkeys/hotkeys';
import { useHotkeys } from 'app/hotkeys/useHotkey';
import { partsOf } from 'app/share-card/card';
import { useNoChrome } from 'app/shell/chrome';
import { itemsIn, usePageReady } from 'app/sign-in/page-ready';
import { errorMessage } from 'app/utils/errors';
import { noop } from 'app/utils/functions';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Scenes, sceneNames } from './Scenes';
import * as styles from './Show.m.scss';

const upright = '(orientation: portrait)';
/** Is the window taller than it is wide? */
const usePortrait = () =>
  useSyncExternalStore(
    (onChange) => {
      const m = matchMedia(upright);
      m.addEventListener('change', onChange);
      return () => m.removeEventListener('change', onChange);
    },
    () => matchMedia(upright).matches,
  );

const toggleFullScreen = () => {
  (document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen({ navigationUI: 'hide' })
  ).catch(noop);
};

/** True for a while after each call to `wake`, and right after the page opens. */
function useAwake(ms: number) {
  const [awake, setAwake] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wake = useCallback(() => {
    setAwake(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAwake(false), ms);
  }, [ms]);
  useEffect(() => {
    wake();
    return () => clearTimeout(timer.current);
  }, [wake]);
  return [awake, wake] as const;
}

/**
 * One build, big and clean, for recording. It takes the whole window, and everything scales with
 * it. Names and pictures come from the small item database even when signed in, since this page
 * never needs anyone's own gear.
 */
export default function ShowPage(_props: { account?: DestinyAccount }) {
  const { buildId = '' } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [drafts] = useDrafts();
  const [remote, setRemote] = useState<Build>();
  const [error, setError] = useState('');
  const [scene, setScene] = useState(0);
  const [waited, setWaited] = useState(false);
  const [artLoaded, setArtLoaded] = useState('');
  const [hint, showHint] = useAwake(5000);
  const [pointer, showPointer] = useAwake(1500);
  const portrait = usePortrait();
  /** Undefined follows the default: shown once the video is out, a surprise until then */
  const [scoreOn, setScoreOn] = useState<boolean>();

  const local = drafts.find((b) => b.id === buildId);
  const build = local ?? remote;
  const defs = usePageReady(undefined, 'items', build ? itemsIn(build) : [])!;
  const gone = Boolean(error) || (!local && !communityOnline);
  const wish = Boolean(build?.wishlist) && params.get('wishlist') === '1';
  const asked = params.get('tall');
  const tall = asked === null ? portrait : asked === '1';
  useNoChrome(!gone);
  usePageTitle(build?.title ?? 'Build');

  useEffect(() => {
    if (!local && communityOnline) {
      setError('');
      getBuild(buildId)
        .then(setRemote)
        .catch((e) => setError(errorMessage(e)));
    }
  }, [buildId, local]);

  // If the item files can't load, show the words that are there
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), 8000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(
    () => () => {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(noop);
      }
    },
    [],
  );

  const hasWish = Boolean(build?.wishlist);
  const set = useCallback(
    (key: string, value: string) =>
      setParams(
        (old) => {
          const next = new URLSearchParams(old);
          next.set(key, value);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  const flip = useCallback(() => {
    if (hasWish) {
      set('wishlist', wish ? '0' : '1');
    }
  }, [hasWish, set, wish]);
  const isPublic = typeof build?.tested?.score === 'number';
  const hasScore = isPublic || typeof build?.score === 'number';
  const withScore = scoreOn ?? isPublic;
  const flipScore = useCallback(() => setScoreOn(!withScore), [withScore]);
  const step = useCallback(
    (by: number) => setScene((s) => Math.min(sceneNames.length - 1, Math.max(0, s + by))),
    [],
  );
  const leave = useCallback(
    () => navigate(`../builds/${buildId}`, { replace: true }),
    [buildId, navigate],
  );

  const hotkeys = useMemo((): Hotkey[] => {
    if (gone) {
      return [];
    }
    const key = (combo: string, description: string, callback: Hotkey['callback']) => ({
      combo,
      description,
      callback,
    });
    return [
      ...['right', 'down', 'pagedown'].map((k) => key(k, 'Next part', () => step(1))),
      ...['left', 'up', 'pageup'].map((k) => key(k, 'Part before', () => step(-1))),
      key('space', 'Next part', (e) => {
        // Space also presses a button that has focus
        if (e.target instanceof HTMLButtonElement) {
          e.target.click();
        } else {
          step(1);
        }
      }),
      ...sceneNames.map((name, i) => key(String(i + 1), name, () => setScene(i))),
      key('w', 'Main or Wishlist version', flip),
      ...(hasScore ? [key('s', 'Show or hide the score', flipScore)] : []),
      key('f', 'Full screen', toggleFullScreen),
      key('h', 'Show the buttons', showHint),
      key('esc', 'Back to the build', leave),
    ];
  }, [flip, flipScore, gone, hasScore, leave, showHint, step]);
  useHotkeys(hotkeys);

  if (gone) {
    return (
      <div className={clsx('dim-page', styles.gone)}>
        <h1>{error || "That build isn't here anymore."}</h1>
        <p>
          <Link to="../builds">Back to builds</Link>
        </p>
      </div>
    );
  }

  const shared = build && (wish ? build.wishlist! : build.loadout);
  const ready =
    Boolean(shared) &&
    (waited ||
      ![...shared!.equipped.map((i) => i.hash), ...shared!.mods].some((h) => defs.isLoading?.(h)));
  const art = build && buildArt(defs, build);
  const button = (label: string, shortcut: string, onClick: () => void) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        // Give the keys back to the page, unless the button was pressed with one
        if (e.detail) {
          e.currentTarget.blur();
        }
        showHint();
        onClick();
      }}
    >
      {label} <kbd>{shortcut}</kbd>
    </button>
  );

  return (
    // The keys above do the same as clicking
    <div
      className={clsx(styles.room, tall && styles.tall, !pointer && !hint && styles.still)}
      style={build && ({ '--build': buildColor(defs, build) } as React.CSSProperties)}
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse') {
          showPointer();
          // The buttons only come back when the mouse goes to them
          if (e.clientY > window.innerHeight * 0.88) {
            showHint();
          }
        }
      }}
      onClick={(e) => {
        const touch = (e.nativeEvent as PointerEvent).pointerType === 'touch';
        if (touch && e.clientY > window.innerHeight * 0.88) {
          showHint();
        } else {
          step(touch && e.clientX < window.innerWidth / 3 ? -1 : 1);
        }
      }}
    >
      <div className={styles.stage}>
        {art && (
          // Waits for the picture so it fades in whole
          // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
          <img
            key={art}
            className={clsx(
              styles.art,
              artLoaded === art && styles.artOn,
              scene > 0 && styles.artBack,
            )}
            src={bungieNetPath(art)}
            alt=""
            onLoad={() => setArtLoaded(art)}
          />
        )}
        <div className={clsx(styles.shade, scene > 0 && styles.shadeBack)} />
        {build ? (
          <Scenes
            build={build}
            parts={partsOf(defs, build, shared!, wish)}
            wish={wish}
            tall={tall}
            scene={scene}
            ready={ready}
            score={withScore ? (build.tested?.score ?? build.score ?? undefined) : undefined}
          />
        ) : (
          <p className={styles.waiting}>Loading the build</p>
        )}
      </div>
      <div
        className={clsx(styles.hint, hint && styles.hintOn)}
        role="toolbar"
        aria-label="Controls"
      >
        {button('Leave', 'Esc', leave)}
        {button('Back', '\u2190', () => step(-1))}
        {button('Next', '\u2192', () => step(1))}
        {hasWish && button(wish ? 'Main version' : 'Wishlist version', 'W', flip)}
        {hasScore && button(withScore ? 'Hide score' : 'Show score', 'S', flipScore)}
        {button(tall ? 'Wide' : 'Tall', '', () => set('tall', tall ? '0' : '1'))}
        {document.fullscreenEnabled && button('Full screen', 'F', toggleFullScreen)}
      </div>
    </div>
  );
}
