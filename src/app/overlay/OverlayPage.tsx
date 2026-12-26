/* eslint css-modules/no-unused-class: off -- shared with OverlayPlate */
import { learnClock, serverNow } from 'app/matches/clock';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { OverlayData, cleanData, counted, lookFrom } from './overlay-data';
import * as styles from './Overlay.m.scss';
import OverlayPlate from './OverlayPlate';
import {
  Watched,
  backOff,
  boundedFetch,
  bungieWait,
  look,
  loop,
  minute,
  nothingYet,
  serverWait,
} from './watch';

/** Keeps up with the build being tested and its matches, for as long as the page is open. */
function useOverlay(key: string) {
  const [data, setData] = useState<OverlayData>();
  const [watched, setWatched] = useState<Watched>(nothingYet);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    let closed = false;
    let current: { data: OverlayData; raw: string; changed: number } | undefined;
    let seen = nothingYet;
    let serverFails = 0;
    let bungieFails = 0;
    let bungieAsked = 0;
    let serverAsked = 0;

    const matches = loop(async () => {
      if (!current?.data.session) {
        return minute;
      }
      const asked = current.data;
      bungieAsked = Date.now();
      try {
        const next = await look(seen, asked, serverNow);
        bungieFails = 0;
        // An older session's matches are of no use once a new one has started
        if (!closed && current?.data.session?.start === asked.session!.start) {
          seen = next;
          setWatched(next);
        }
        return bungieWait(asked.session, serverNow());
      } catch {
        // The numbers on screen stay, with their age next to them
        return backOff(bungieFails++);
      }
    });

    const server = loop(async () => {
      const sent = Date.now();
      serverAsked = sent;
      try {
        const r = await boundedFetch(`${$BUILDS_API_URL}/overlay/${encodeURIComponent(key)}`);
        const answer = (await r.json()) as { error?: string; now?: number; updated?: number };
        if (closed) {
          return minute;
        }
        if (r.status === 404 && answer.error) {
          current = undefined;
          seen = nothingYet;
          setData(undefined);
          setWatched(nothingYet);
          setGone(true);
          return 5 * minute;
        }
        const next = r.ok ? cleanData(answer) : undefined;
        if (!next) {
          throw new Error('That is not an overlay');
        }
        serverFails = 0;
        learnClock(answer.now, sent);
        setGone(false);
        const raw = JSON.stringify(next);
        if (raw !== current?.raw) {
          const was = current?.data;
          current = { data: next, raw, changed: answer.updated ?? serverNow() };
          setData(next);
          if (
            next.session?.start !== was?.session?.start ||
            next.session?.end !== was?.session?.end ||
            next.account.id !== was?.account.id
          ) {
            matches.run();
          }
        }
        return serverWait(serverNow() - current.changed);
      } catch {
        return backOff(serverFails++);
      }
    });

    /** Back from no internet, or back on screen: catch up now instead of at the next turn */
    const wake = () => {
      if (!document.hidden) {
        if (serverFails || Date.now() - serverAsked > minute) {
          server.run();
        }
        if (bungieFails || Date.now() - bungieAsked > minute) {
          matches.run();
        }
      }
    };
    server.run();
    matches.run();
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      closed = true;
      server.stop();
      matches.stop();
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [key]);
  return { data, watched, gone };
}

/** The page OBS shows over a game. Nothing on it ever needs a click. */
export default function OverlayPage() {
  const { overlayKey = '' } = useParams();
  const [params] = useSearchParams();
  const { data, watched, gone } = useOverlay(overlayKey);
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), 10_000);
    return () => clearInterval(timer);
  }, []);
  // `now` can be a few seconds behind an answer that just came in
  const clock = Math.max(now, watched.checked ?? 0);

  const matches = useMemo(() => Object.values(watched.matches), [watched.matches]);
  const count = data?.session ? counted(matches, data.session, data.kinds).length : 0;
  const start = data?.session?.start;
  const before = useRef({ start, count: -1 });
  const [fresh, setFresh] = useState(false);
  const loaded = Boolean(watched.checked) && watched.start === start;
  useEffect(() => {
    const was = before.current;
    before.current = { start, count: loaded ? count : -1 };
    if (loaded && was.start === start && was.count >= 0 && count > was.count) {
      setFresh(true);
    }
  }, [start, count, loaded]);
  useEffect(() => {
    if (fresh) {
      const timer = setTimeout(() => setFresh(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [fresh]);

  return (
    <div className={styles.page}>
      {gone ? (
        <p className={styles.note}>
          This overlay link is off. Copy the new one from your Match Log.
        </p>
      ) : (
        data && (
          <div className={styles.frame}>
            <OverlayPlate
              data={data}
              look={lookFrom(data.look, params)}
              matches={matches}
              delay={watched}
              now={clock}
              fresh={fresh}
            />
          </div>
        )
      )}
    </div>
  );
}
