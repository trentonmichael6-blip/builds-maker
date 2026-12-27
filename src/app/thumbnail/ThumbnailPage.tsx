/* eslint css-modules/no-unused-class: off -- shares its stylesheet with Preview */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { communityOnline, getBuild, useDrafts } from 'app/community/client';
import { buildArt, buildColor } from 'app/community/look';
import { Build } from 'app/community/types';
import { Waiting } from 'app/dim-ui/State';
import { Piece, partsOf } from 'app/share-card/card';
import { itemsIn, usePageReady } from 'app/sign-in/page-ready';
import { errorMessage } from 'app/utils/errors';
import { usePageTitle } from 'app/utils/hooks';
import { useLocalSetting } from 'app/utils/local-setting';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import Preview from './Preview';
import * as styles from './Thumbnail.m.scss';
import {
  Art,
  Face,
  Look,
  Spot,
  fullSize,
  keepIn,
  layouts,
  loadArt,
  loadFonts,
  startSpot,
  toFile,
  toPng,
} from './draw';
import { dropFace, keepFace, lastFace, openFace, withOutline } from './face';
import { Saved, hotColors, readSettings, settingsKey, spotKey } from './settings';
import { sizeText, startHot, startTitle } from './words';

/** Make a 1280x720 picture of a build for a YouTube video. */
export default function ThumbnailPage(_props: { account?: DestinyAccount }) {
  const { buildId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const [drafts] = useDrafts();
  const [remote, setRemote] = useState<Build>();
  const [error, setError] = useState('');
  const local = drafts.find((b) => b.id === buildId);
  const build = local ?? (remote?.id === buildId ? remote : undefined);
  usePageTitle('Thumbnail');

  useEffect(() => {
    if (!local && communityOnline) {
      setError('');
      getBuild(buildId)
        .then(setRemote)
        .catch((e) => setError(errorMessage(e)));
    }
  }, [buildId, local]);

  if (!build) {
    const gone = Boolean(error) || !communityOnline;
    return (
      <div className={clsx('dim-page', styles.page)}>
        <h1>{gone ? error || "That build isn't here anymore." : 'Make a thumbnail'}</h1>
        {gone ? <Link to="../builds">All builds</Link> : <Waiting>Loading the build</Waiting>}
      </div>
    );
  }
  const wish = Boolean(build.wishlist) && params.get('wishlist') === '1';
  return (
    <div className={clsx('dim-page', styles.page)}>
      <Link to={`../builds/${build.id}`}>
        Back to {build.title} {build.version}
      </Link>
      <h1>Make a thumbnail</h1>
      {build.wishlist && (
        <div className={styles.row} role="group" aria-label="Version">
          {[false, true].map((on) => (
            <button
              key={String(on)}
              type="button"
              aria-pressed={wish === on}
              className={clsx('dim-button', { selected: wish === on })}
              onClick={() => setParams(on ? { wishlist: '1' } : {}, { replace: true })}
            >
              {on ? 'Wishlist' : `Main ${build.version}`}
            </button>
          ))}
        </div>
      )}
      <Maker key={`${build.id} ${String(wish)}`} build={build} wish={wish} />
    </div>
  );
}

const noArt: Art = { gear: [] };

function Maker({ build, wish }: { build: Build; wish: boolean }) {
  // Names and pictures come from the small item database, so this works signed out too
  const defs = usePageReady(undefined, 'items', itemsIn(build))!;
  const [raw, saveRaw] = useLocalSetting<unknown>(settingsKey, null);
  const saved = useMemo(() => readSettings(raw), [raw]);
  const change = (next: Partial<Saved>) => saveRaw({ ...saved, ...next });

  const [title, setTitle] = useState(() => startTitle(build.title, build.classType, wish));
  const [hot, setHot] = useState(() => startHot(build.title));
  const [line, setLine] = useState('');
  const [heroHash, setHeroHash] = useState<number>();
  const [art, setArt] = useState(noArt);
  const [artReady, setArtReady] = useState(false);
  const [picture, setPicture] = useState<HTMLCanvasElement>();
  const [faceNote, setFaceNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  // What is in the build
  const parts = useMemo(
    () => partsOf(defs, build, wish ? build.wishlist! : build.loadout, wish),
    [build, defs, wish],
  );
  const heroes = [...parts.weapons, parts.exotic].filter((p): p is Piece => Boolean(p?.shot));
  const main = buildArt(defs, build);
  const hero =
    heroes.find((h) => h.hash === heroHash) ?? heroes.find((h) => h.shot === main) ?? heroes[0];
  const shot = hero?.shot ?? (wish ? undefined : main);
  const icon = (hero ?? parts.weapons[0] ?? parts.exotic)?.icon;
  const gear = [...parts.weapons, parts.exotic]
    .filter((p): p is Piece => Boolean(p?.icon))
    .map((p) => ({ icon: p.icon, exotic: p.exotic }));
  const gearKey = JSON.stringify(gear);

  useEffect(() => {
    let old = false;
    Promise.all([loadArt(shot, icon, JSON.parse(gearKey) as typeof gear), loadFonts()]).then(
      ([a]) => {
        if (!old) {
          setArt(a);
          setArtReady(true);
        }
      },
      () => setArtReady(true),
    );
    return () => {
      old = true;
    };
  }, [gearKey, icon, shot]);

  const color = buildColor(defs, build);
  const { layout, right, caps, outline, flip } = saved;
  const hotColor = saved.hot === 'build' ? color : saved.hot;
  const look = useMemo(
    (): Look => ({ layout, right, title, hot, hotColor, caps, line: line.trim(), color }),
    [caps, color, hot, hotColor, layout, line, right, title],
  );
  const shown = useMemo(
    () => (artReady ? (saved.gear ? art : { ...art, gear: [] }) : undefined),
    [art, artReady, saved.gear],
  );

  // The face from last time
  useEffect(() => {
    lastFace().then((f) => setPicture((p) => p ?? f));
  }, []);
  const drawn = useMemo(
    () => picture && withOutline(picture, outline ? '#ffffff' : undefined),
    [outline, picture],
  );
  const face: Face | undefined = drawn && {
    picture: drawn,
    shape: drawn.width / drawn.height,
    flip,
    spot: keepIn(saved.spots[spotKey(saved)] ?? startSpot(saved), drawn.width / drawn.height),
  };
  const move = (spot: Spot) =>
    change({
      spots: { ...saved.spots, [spotKey(saved)]: keepIn(spot, face?.shape ?? 1) },
    });

  const pickFile = useRef<HTMLInputElement>(null);
  const openFile = async (file: File) => {
    setFaceNote('Opening your picture');
    try {
      const f = await openFace(file);
      setPicture(f);
      setFaceNote(
        (await keepFace(f))
          ? 'Kept in this browser for next time.'
          : "This one can't be kept for next time, but you can use it now.",
      );
    } catch (e) {
      setFaceNote(errorMessage(e));
    }
  };
  const latest = useRef(openFile);
  useEffect(() => {
    latest.current = openFile;
  });
  // Paste or drop anywhere on the page
  useEffect(() => {
    const take = (e: ClipboardEvent | DragEvent, files?: FileList) => {
      const file = files?.[0];
      if (file) {
        e.preventDefault();
        latest.current(file);
      }
    };
    const paste = (e: ClipboardEvent) => take(e, e.clipboardData?.files);
    const drop = (e: DragEvent) => take(e, e.dataTransfer?.files);
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
      }
    };
    window.addEventListener('paste', paste);
    window.addEventListener('drop', drop);
    window.addEventListener('dragover', over);
    return () => {
      window.removeEventListener('paste', paste);
      window.removeEventListener('drop', drop);
      window.removeEventListener('dragover', over);
    };
  }, []);

  const make = async (what: string, run: () => Promise<string>) => {
    setBusy(true);
    setStatus('');
    try {
      setStatus(await run());
    } catch (e) {
      setStatus(`Couldn't ${what} the image. ${errorMessage(e)}`);
    } finally {
      setBusy(false);
    }
  };
  const download = () =>
    make('make', async () => {
      const { blob, kind, ending } = await toFile(fullSize(look, shown!, face));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${
        title
          .replace(/[^\p{L}\p{N} .-]+/gu, '')
          .trim()
          .slice(0, 60) || 'build'
      } thumbnail.${ending}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      return kind === 'PNG'
        ? `Saved as a PNG, ${sizeText(blob.size)}. YouTube takes up to 2 MB.`
        : `Saved as a JPG, ${sizeText(blob.size)}, because the PNG was over YouTube's 2 MB limit.`;
    });
  const copy = () =>
    make('copy', async () => {
      try {
        // Handed over as a promise, since Safari wants the copy to start right at the click
        const png = toPng(fullSize(look, shown!, face));
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      } catch {
        throw new Error('Download it instead.');
      }
      return 'Image copied.';
    });

  const toggle = (label: string, on: boolean, onClick: () => void, key?: string | number) => (
    <button
      key={key}
      type="button"
      aria-pressed={on}
      className={clsx('dim-button', { selected: on })}
      onClick={onClick}
    >
      {label}
    </button>
  );
  const words = title.split(/\s+/).filter(Boolean);

  return (
    <div className={styles.maker}>
      <div className={styles.stage}>
        <Preview
          look={look}
          art={shown}
          face={face}
          onMove={move}
          onPick={() => pickFile.current?.click()}
        />
      </div>
      <div className={styles.controls}>
        <section>
          <h2 id="thumb-layout">Layout</h2>
          <div className={styles.row} role="group" aria-labelledby="thumb-layout">
            {layouts.map((l) =>
              toggle(l.name, layout === l.id, () => change({ layout: l.id }), l.id),
            )}
          </div>
          <div className={styles.row}>
            <button type="button" className="dim-button" onClick={() => change({ right: !right })}>
              Switch sides
            </button>
            {toggle('Small gear icons', saved.gear, () => change({ gear: !saved.gear }))}
          </div>
        </section>

        <section>
          <h2>Words</h2>
          <label className={styles.field}>
            <span>Title</span>
            <input
              name="title"
              maxLength={60}
              value={title}
              autoComplete="off"
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <p className={styles.dim}>
            {words.length > 6
              ? `That's ${words.length} words. 3 to 6 are easiest to read when it's small.`
              : '3 to 6 words are easiest to read.'}
          </p>
          {words.length > 0 && (
            <div className={styles.row} role="group" aria-label="Words that stand out">
              <span className={styles.lead}>Press a word to make it stand out</span>
              {words.map((w, i) =>
                toggle(
                  w,
                  hot.includes(i),
                  () => setHot(hot.includes(i) ? hot.filter((x) => x !== i) : [...hot, i]),
                  i,
                ),
              )}
            </div>
          )}
          <div className={styles.row} role="group" aria-label="Color of those words">
            {hotColors.map(([value, name]) => (
              <button
                key={value}
                type="button"
                aria-pressed={saved.hot === value}
                className={clsx('dim-button', styles.color, { selected: saved.hot === value })}
                onClick={() => change({ hot: value })}
              >
                <i style={{ background: value === 'build' ? color : value }} />
                {name}
              </button>
            ))}
          </div>
          <div className={styles.row}>
            {toggle('All capitals', caps, () => change({ caps: !caps }))}
          </div>
          <label className={styles.field}>
            <span>Small line (optional)</span>
            <input
              name="line"
              maxLength={40}
              value={line}
              autoComplete="off"
              placeholder={`${build.mode === 'Any' ? 'Works anywhere' : build.mode}, version ${build.version}`}
              onChange={(e) => setLine(e.target.value)}
            />
          </label>
        </section>

        {heroes.length > 1 && (
          <section>
            <h2>Item</h2>
            <label className={styles.field}>
              <span>The big picture</span>
              <select value={hero?.hash} onChange={(e) => setHeroHash(Number(e.target.value))}>
                {heroes.map((h) => (
                  <option key={h.hash} value={h.hash}>
                    {h.name}
                  </option>
                ))}
              </select>
            </label>
          </section>
        )}

        <section>
          <h2>Your face or avatar</h2>
          <input
            ref={pickFile}
            type="file"
            hidden
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                openFile(file);
              }
              // So the same file can be picked again
              e.target.value = '';
            }}
          />
          <div className={styles.row}>
            <button type="button" className="dim-button" onClick={() => pickFile.current?.click()}>
              {picture ? 'Use another picture' : 'Add a picture'}
            </button>
            {picture && (
              <button
                type="button"
                className="dim-button"
                onClick={() => {
                  setPicture(undefined);
                  dropFace();
                  setFaceNote('Removed from this browser.');
                }}
              >
                Remove it
              </button>
            )}
          </div>
          <p className={styles.dim}>
            It stays in this browser and is never sent anywhere. A PNG with a see-through background
            looks best. You can also drop or paste one here.
          </p>
          {faceNote && (
            <p className={styles.note} role="status">
              {faceNote}
            </p>
          )}
          {face && (
            <>
              <label className={styles.field}>
                <span>Size</span>
                <input
                  type="range"
                  min={120}
                  max={1400}
                  step={10}
                  value={face.spot.h}
                  onChange={(e) => move({ ...face.spot, h: Number(e.target.value) })}
                />
              </label>
              <div className={styles.row}>
                {toggle('White outline', outline, () => change({ outline: !outline }))}
                {toggle('Flip', flip, () => change({ flip: !flip }))}
                <button
                  type="button"
                  className="dim-button"
                  onClick={() => {
                    const { [spotKey(saved)]: _, ...spots } = saved.spots;
                    change({ spots });
                  }}
                >
                  Put it back
                </button>
              </div>
              <p className={styles.dim}>
                Drag it on the preview to move it. With a keyboard, use the arrow keys, plus and
                minus.
              </p>
            </>
          )}
        </section>

        <div className={styles.finish}>
          <div className={styles.row}>
            <button
              type="button"
              className={clsx('dim-button', styles.primary)}
              disabled={busy || !shown}
              onClick={download}
            >
              Download
            </button>
            <button type="button" className="dim-button" disabled={busy || !shown} onClick={copy}>
              Copy image
            </button>
          </div>
          <p role="status">{busy ? 'Making the image' : status || '1280 x 720 pixels'}</p>
        </div>
      </div>
    </div>
  );
}
