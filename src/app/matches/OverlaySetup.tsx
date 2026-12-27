/* eslint css-modules/no-unused-class: off -- these files share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { complain } from 'app/community/VoteBox';
import { communityOnline } from 'app/community/client';
import useConfirm from 'app/dim-ui/useConfirm';
import { showNotification } from 'app/notifications/notifications';
import OverlayPlate from 'app/overlay/OverlayPlate';
import {
  Kinds,
  Look,
  Part,
  cleanLook,
  previewMatches,
  sameSession,
  sessionToSend,
  sourceSize,
} from 'app/overlay/overlay-data';
import { isPrivate, publicHistory } from 'app/overlay/watch';
import { siteOrigin } from 'app/utils/site-origin';
import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as styles from './Matches.m.scss';
import { serverNow } from './clock';
import { MatchLog } from './match-stats';
import { OverlayControls } from './my-overlay';

const partNames: [Part, string][] = [
  ['version', 'Version'],
  ['record', 'Wins and losses'],
  ['kd', 'K/D'],
  ['last', 'Last match'],
  ['delay', 'How old the numbers are'],
];

/** Everything about the page OBS shows: turning it on, its link, and how it looks. */
export default function OverlaySetup({
  account,
  characterIds,
  log,
  checked,
  overlay,
}: {
  account: DestinyAccount;
  characterIds: string;
  log: MatchLog;
  checked?: number;
  overlay: OverlayControls;
}) {
  const { mine, late, changed, retry, turnOn, turnOff, newLink, setOptions } = overlay;
  const [dialog, confirm] = useConfirm();
  const [busy, setBusy] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const [openOptions, setOpenOptions] = useState(false);
  /** Options picked here that the server hasn't confirmed yet */
  const [picked, setPicked] = useState<{ look?: Look; kinds?: Kinds }>({});
  const latest = useRef(0);
  const [closed, setClosed] = useState<boolean>();
  const [now, setNow] = useState(serverNow);
  const { on, key, data } = mine;

  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), 30_000);
    return () => clearInterval(timer);
  }, []);

  // This page reads matches as you. The overlay can only see what everyone can.
  const checkPrivacy = useCallback(async () => {
    try {
      await publicHistory(
        { type: account.originalPlatformType, id: account.membershipId, characters: [] },
        characterIds.split(',')[0],
        1,
      );
      setClosed(false);
    } catch (e) {
      setClosed(isPrivate(e));
    }
  }, [account, characterIds]);
  useEffect(() => {
    if (on && characterIds) {
      checkPrivacy();
    }
  }, [on, characterIds, checkPrivacy]);

  const here = useMemo(() => sessionToSend(log), [log]);
  const matches = useMemo(() => previewMatches(log), [log]);

  if (!communityOnline) {
    return null;
  }
  const run = async (job: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await job();
      if (done) {
        showNotification({ type: 'success', title: done });
      }
    } catch (e) {
      complain(e);
    } finally {
      setBusy(false);
    }
  };

  if (!on || !data) {
    return (
      <section>
        {dialog}
        <h2>Stream overlay</h2>
        <p>
          A see-through page for OBS that shows the build you&apos;re testing, your record and your
          K/D. It follows Start and Stop here. If you turned it on from another device, turn it on
          here too and it keeps the same link.
        </p>
        <button
          type="button"
          className="dim-button"
          disabled={busy || !characterIds}
          onClick={() =>
            run(async () => {
              await turnOn();
              setOpenOptions(true);
            })
          }
        >
          Turn on the overlay
        </button>
      </section>
    );
  }

  const look = picked.look ?? cleanLook(data.look);
  const kinds = picked.kinds ?? data.kinds;
  const size = sourceSize[look.layout];
  const link = `${siteOrigin()}${$PUBLIC_PATH}overlay/${key}`;
  const set = async (change: { look?: Look; kinds?: Kinds }) => {
    const request = ++latest.current;
    setPicked((p) => ({ ...p, ...change }));
    try {
      await setOptions(change);
    } catch (e) {
      complain(e);
    }
    if (request === latest.current) {
      setPicked({});
    }
  };
  const setLook = (change: Partial<Look>) => set({ look: { ...look, ...change } });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      showNotification({ type: 'success', title: 'Overlay link copied' });
    } catch {
      setShowLink(true);
      showNotification({
        type: 'error',
        title: "Couldn't copy the link",
        body: 'It is shown on the page now. Copy it from there.',
      });
    }
  };
  const pick = <T extends string>(
    name: string,
    value: T,
    options: [T, string][],
    onPick: (value: T) => void,
  ) => (
    <label>
      <span>{name}</span>
      <select value={value} onChange={(e) => onPick(e.target.value as T)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
  const other = !late && !sameSession(here, data.session);

  return (
    <section>
      {dialog}
      <h2>Stream overlay</h2>
      <p role="status">
        {late ? (
          <>The overlay hasn&apos;t heard about your last change. {late} It keeps trying.</>
        ) : data.session ? (
          <>
            On. It shows <bdi>{data.session.name}</bdi> {data.session.version}
            {data.session.end ? ', which you stopped testing.' : '.'}
          </>
        ) : (
          'On. It stays empty until you press Start.'
        )}
      </p>
      {late && (
        <button type="button" className="dim-button" onClick={retry}>
          Try now
        </button>
      )}
      {other && (
        <div className={styles.notice}>
          <p>
            That came from another device.{' '}
            {here ? "This one's last session is different." : 'This one has no sessions.'}
          </p>
          {here && (
            <button type="button" className="dim-button" onClick={() => changed()}>
              Show this device&apos;s session
            </button>
          )}
        </div>
      )}
      {closed && (
        <div className={styles.notice}>
          <p>
            The overlay can&apos;t see your matches, because your Destiny history is private. On
            Bungie.net, open Settings, then Privacy, and turn on showing your Destiny game activity.
            It can take a few minutes to work.
          </p>
          <button type="button" className="dim-button" onClick={checkPrivacy}>
            Check again
          </button>
        </div>
      )}

      <div className={styles.row}>
        <button type="button" className={clsx('dim-button', styles.primary)} onClick={copy}>
          Copy link
        </button>
        <button type="button" className="dim-button" onClick={() => setShowLink(!showLink)}>
          {showLink ? 'Hide link' : 'Show link'}
        </button>
        <button
          type="button"
          className="dim-button"
          aria-expanded={openOptions}
          onClick={() => setOpenOptions(!openOptions)}
        >
          {openOptions ? 'Close options' : 'Options and OBS steps'}
        </button>
      </div>
      {showLink && <code className={styles.link}>{link}</code>}
      <p className={styles.dim}>
        Keep the link to yourself. Anyone who has it can see this overlay and which Destiny account
        it is for.
      </p>

      {openOptions && (
        <>
          <h3>Preview</h3>
          <div
            className={clsx(styles.preview, look.layout === 'box' && styles.previewBox)}
            style={{ aspectRatio: `${size.width} / ${size.height}` }}
          >
            <OverlayPlate
              data={{ session: here, kinds }}
              look={look}
              matches={matches}
              delay={{ newest: matches.at(0), checked: checked ?? now }}
              now={Math.max(now, checked ?? 0)}
            />
          </div>
          {!here && <p>Press Start on a build to see it here.</p>}
          {Boolean(here?.end) && look.idle === 'hide' && (
            <p>Empty, because no build is being tested.</p>
          )}

          <h3>Options</h3>
          <div className={styles.options}>
            {pick(
              'Shape',
              look.layout,
              [
                ['bar', 'Bar'],
                ['box', 'Box'],
              ],
              (layout) => setLook({ layout }),
            )}
            {pick(
              'Size',
              look.size,
              [
                ['l', 'Large'],
                ['m', 'Medium'],
                ['s', 'Small'],
              ],
              (x) => setLook({ size: x }),
            )}
            {pick(
              'Side',
              look.side,
              [
                ['left', 'Left'],
                ['right', 'Right'],
              ],
              (side) => setLook({ side }),
            )}
            {pick(
              'Matches that count',
              kinds,
              [
                ['all', 'All'],
                ['pvp', 'PvP'],
                ['gambit', 'Gambit'],
                ['pve', 'PvE'],
              ],
              (x) => set({ kinds: x }),
            )}
            {pick(
              'After you stop',
              look.idle,
              [
                ['last', 'Keep the last session'],
                ['hide', 'Show nothing'],
              ],
              (idle) => setLook({ idle }),
            )}
          </div>
          <fieldset className={styles.checks}>
            <legend>Show</legend>
            {partNames.map(([part, name]) => (
              <label key={part}>
                <input
                  type="checkbox"
                  checked={!look.hide.includes(part)}
                  onChange={(e) =>
                    setLook({
                      hide: e.target.checked
                        ? look.hide.filter((h) => h !== part)
                        : [...look.hide, part],
                    })
                  }
                />
                {name}
              </label>
            ))}
          </fieldset>

          <h3>Put it in OBS</h3>
          <ol className={styles.steps}>
            <li>Press Copy link above. In OBS, under Sources, press + and pick Browser.</li>
            <li>
              Paste the link in URL. Set Width to {size.width} and Height to {size.height}, then
              press OK.
            </li>
            <li>
              Drag it where you want it over your game. If it stays empty, press Start here and
              update OBS to version 31 or newer.
            </li>
          </ol>
          <p className={styles.dim}>
            The overlay asks for changes once a minute, so give Start and Stop a minute to show. New
            matches also wait on Bungie.net, which takes a few minutes after a match ends.
          </p>

          <div className={styles.row}>
            <button
              type="button"
              className="dim-button"
              disabled={busy}
              onClick={async () => {
                if (
                  await confirm(
                    'Change the link? The old one stops working, so you need to paste the new one in OBS.',
                  )
                ) {
                  setShowLink(false);
                  run(newLink, 'New link made. Copy it into OBS.');
                }
              }}
            >
              Change the link
            </button>
            <button
              type="button"
              className="dim-button"
              disabled={busy}
              onClick={async () => {
                if (await confirm('Turn the overlay off? Its link stops working.')) {
                  setShowLink(false);
                  run(turnOff);
                }
              }}
            >
              Turn off
            </button>
          </div>
        </>
      )}
    </section>
  );
}
