/* eslint css-modules/no-unused-class: off -- these files share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import { communityOnline, ensureSession, getBuild, useDrafts } from 'app/community/client';
import { complain } from 'app/community/VoteBox';
import BungieImage from 'app/dim-ui/BungieImage';
import Sheet from 'app/dim-ui/Sheet';
import { useD2Definitions } from 'app/manifest/selectors';
import { showNotification } from 'app/notifications/notifications';
import { addMatches, changeResults } from 'app/results/results';
import { useCharacters } from 'app/results/useResults';
import { SignInNeeded } from 'app/sign-in/sign-in';
import { DimError } from 'app/utils/dim-error';
import { errorMessage } from 'app/utils/errors';
import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { explainError, loadWeapons } from './api';
import { serverNow } from './clock';
import {
  MatchLog,
  TestSession,
  WeaponKills,
  bestMatch,
  recordOf,
  sessionMatches,
  tally,
} from './match-stats';
import * as styles from './Matches.m.scss';
import { SessionCardContent, drawSessionCard, sessionCardSize } from './session-image';
import { caution, day, lasted, matchCount, matchResult } from './session-words';
import { settling } from './useSessionCheck';

/** Match reports are big, so only a few load at once */
const atOnce = 3;

/** Kills by weapon over a whole session, best first. */
function useWeapons(ids: string[], membershipId: string) {
  const [found, setFound] = useState<{ key: string; list: WeaponKills[]; missed: number }>();
  const key = ids.join();
  useEffect(() => {
    let closed = false;
    const todo = key ? key.split(',') : [];
    const kills = new Map<number, WeaponKills>();
    let missed = 0;
    const work = async () => {
      for (let id = todo.shift(); id; id = closed ? undefined : todo.shift()) {
        try {
          for (const w of await loadWeapons(id, membershipId)) {
            const old = kills.get(w.hash);
            kills.set(w.hash, {
              hash: w.hash,
              kills: w.kills + (old?.kills ?? 0),
              precise: w.precise + (old?.precise ?? 0),
            });
          }
        } catch {
          missed++;
        }
      }
    };
    Promise.all(Array.from({ length: atOnce }, work)).then(
      () => {
        if (!closed) {
          setFound({ key, list: [...kills.values()].sort((a, b) => b.kills - a.kills), missed });
        }
      },
      () => undefined,
    );
    return () => {
      closed = true;
    };
  }, [key, membershipId]);
  return found?.key === key ? found : undefined;
}

/** The results of one session, with a picture of them to post. */
export default function SessionResults({
  account,
  log,
  session: s,
  onClose,
}: {
  account: DestinyAccount;
  log: MatchLog;
  session: TestSession;
  onClose: () => void;
}) {
  const defs = useD2Definitions()!;
  const matches = useMemo(() => sessionMatches(log, s), [log, s]);
  const ids = useMemo(() => matches.map((m) => m.id), [matches]);
  const weapons = useWeapons(ids, account.membershipId);
  const [openedAt] = useState(serverNow);
  const end = s.end ?? openedAt;
  const t = tally(matches);
  const best = bestMatch(matches);
  const decided = t.wins + t.losses;
  const map = best && defs.Activity.getOptional(best.map);
  const mapName = map?.originalDisplayProperties?.name || map?.displayProperties.name;

  const numbers = [
    ...recordOf(t),
    ...(decided ? [{ label: 'Win rate', value: `${Math.round((t.wins / decided) * 100)}%` }] : []),
    { label: 'K/D', value: t.kd.toFixed(2) },
    { label: 'KDA', value: t.kda.toFixed(2) },
  ];
  const top = (weapons?.list ?? []).slice(0, 5).map((w) => {
    const d = defs.InventoryItem.getOptional(w.hash)?.displayProperties;
    return { ...w, name: d?.name || 'Unknown weapon', icon: d?.icon || undefined };
  });
  const when = `${day(s.start)}, ${lasted(end - s.start)}, ${matchCount(t.matches)}`;
  const card: SessionCardContent = {
    title: s.build.name,
    version: s.build.version,
    when,
    // Five only happens with both kinds of matches in one session
    numbers: numbers.length > 4 ? numbers.filter((n) => n.label !== 'Win rate') : numbers,
    best: best && {
      value: `${(best.k / Math.max(best.d, 1)).toFixed(2)} K/D`,
      detail: `${[matchResult(best), mapName].filter(Boolean).join(', ')}: ${best.k} kills, ${best.d} deaths`,
    },
    weapons: top,
    note: caution(t.matches),
    site: (window.location.origin + $PUBLIC_PATH).replace(/^https?:\/\/|\/$/g, ''),
  };

  return (
    <Sheet
      onClose={onClose}
      header={
        <h1 className={styles.sheetTitle}>
          <bdi>{s.build.name}</bdi> {s.build.version}
        </h1>
      }
    >
      <div className={clsx(styles.page, styles.results)}>
        <p>{when}</p>
        {s.end !== undefined && openedAt - s.end < settling && (
          <p className={styles.notice}>
            Matches can still show up. Bungie.net takes a few minutes, and this keeps checking while
            the page is open.
          </p>
        )}
        {best ? (
          <>
            <dl className={styles.numbers}>
              {numbers.map((n) => (
                <div key={n.label}>
                  <dt>{n.label}</dt>
                  <dd>{n.value}</dd>
                </div>
              ))}
            </dl>
            <p>{caution(t.matches)}</p>
            <h2>Best match</h2>
            <p>
              <b>{card.best!.value}</b> {card.best!.detail}
            </p>
            <h2>Top weapons</h2>
            {!weapons && <p className={styles.dim}>Loading weapons…</p>}
            <ul className={styles.guns}>
              {top.map((w) => (
                <li key={w.hash}>
                  {w.icon && <BungieImage src={w.icon} width={32} height={32} alt="" />}
                  {w.name}
                  <b>{w.kills}</b>
                </li>
              ))}
            </ul>
            {weapons && !top.length && !weapons.missed && <p>No weapon kills.</p>}
            {weapons && weapons.missed > 0 && (
              <p className={styles.dim}>
                Weapons from {matchCount(weapons.missed)} didn&apos;t load, so these are too low.
              </p>
            )}
            <Picture card={card} ready={Boolean(weapons)} />
          </>
        ) : (
          <p>No matches in this session yet.</p>
        )}
        {best && s.build.buildId && <AddToBuild account={account} log={log} id={s.build.buildId} />}
      </div>
    </Sheet>
  );
}

function Picture({ card, ready }: { card: SessionCardContent; ready: boolean }) {
  const [tall, setTall] = useState(false);
  const [image, setImage] = useState<{ blob: Blob; url: string; tall: boolean }>();
  const [error, setError] = useState('');
  const json = JSON.stringify(card);
  useEffect(() => {
    if (!ready) {
      return;
    }
    let url = '';
    let closed = false;
    drawSessionCard(JSON.parse(json) as SessionCardContent, tall).then(
      (blob) => {
        if (!closed) {
          url = URL.createObjectURL(blob);
          setImage({ blob, url, tall });
          setError('');
        }
      },
      (e) => !closed && setError(errorMessage(e)),
    );
    return () => {
      closed = true;
      URL.revokeObjectURL(url);
    };
  }, [json, ready, tall]);

  const now = image?.tall === tall ? image : undefined;
  const copy = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': now!.blob })]);
      showNotification({ type: 'success', title: 'Image copied' });
    } catch {
      showNotification({
        type: 'error',
        title: "Couldn't copy the image",
        body: 'Download it instead.',
      });
    }
  };
  const shape = (label: string, on: boolean) => (
    <button
      type="button"
      aria-pressed={tall === on}
      className={clsx('dim-button', { selected: tall === on })}
      onClick={() => setTall(on)}
    >
      {label}
    </button>
  );
  const file = `${card.title} ${card.version} session${tall ? ' tall' : ''}`
    .replace(/[^\w .-]+/g, '')
    .trim();
  return (
    <>
      <h2>Picture</h2>
      <div className={styles.row} role="group" aria-label="Shape">
        {shape('Wide', false)}
        {shape('Tall, for Shorts and stories', true)}
      </div>
      {error ? (
        <p>Couldn&apos;t make the image. {error}</p>
      ) : now ? (
        <img
          className={clsx(styles.picture, tall && styles.tall)}
          src={now.url}
          alt={`${card.title} ${card.version} results: ${card.numbers.map((n) => `${n.label} ${n.value}`).join(', ')}`}
          {...sessionCardSize(tall)}
        />
      ) : (
        <p className={styles.dim}>Making the image…</p>
      )}
      {now && (
        <div className={styles.row}>
          <a className={clsx('dim-button', styles.primary)} href={now.url} download={`${file}.png`}>
            Download image
          </a>
          <button type="button" className="dim-button" onClick={copy}>
            Copy image
          </button>
        </div>
      )}
    </>
  );
}

/** Puts them on the build's own page. The server checks every one with Bungie.net. */
function AddToBuild({ account, log, id }: { account: DestinyAccount; log: MatchLog; id: string }) {
  const [drafts] = useDrafts();
  const characters = useCharacters();
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState('');
  if (!communityOnline || (Array.isArray(drafts) && drafts.some((d) => d.id === id))) {
    return null;
  }
  const add = async () => {
    setBusy('Looking at your matches…');
    setDone('');
    try {
      const build = await getBuild(id);
      await ensureSession();
      const me = { id, mode: build.mode, classType: build.classType };
      changeResults((r) => ({ ...r, builds: [me, ...r.builds.filter((b) => b.id !== id)] }));
      const r = await addMatches(account, characters, log, id, (n, of) =>
        setBusy(`Checked ${n} of ${of} matches…`),
      );
      setDone(
        !r
          ? 'Your matches are being checked already. Try again in a minute.'
          : [
              r.added ? `Added ${matchCount(r.added)}.` : 'Nothing new to add.',
              r.later && "Bungie.net didn't answer for some of them. Try again later.",
            ]
              .filter(Boolean)
              .join(' '),
      );
    } catch (e) {
      if (e instanceof DimError) {
        setDone(`Couldn't get your matches. ${explainError(e)}`);
      } else if (!(e instanceof SignInNeeded)) {
        complain(e);
      }
    } finally {
      setBusy('');
    }
  };
  return (
    <>
      <h2>This build&apos;s page</h2>
      <p>
        Adds this session and your other recent matches with this build to its page. A match counts
        when the build&apos;s guns got at least 60% of the gun kills. New ones are added by
        themselves after that.
      </p>
      <button type="button" className="dim-button" disabled={Boolean(busy)} onClick={add}>
        {busy || 'Add my matches to the build'}
      </button>
      <p role="status">{done}</p>
    </>
  );
}
