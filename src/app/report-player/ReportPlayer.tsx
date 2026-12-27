import CopyButton from 'app/dim-ui/CopyButton';
import ExternalLink from 'app/dim-ui/ExternalLink';
import { useEffect, useRef, useState } from 'react';
import * as styles from './ReportPlayer.m.scss';
import { bungieLinks, matchLink } from './bungie-links';
import { reportPlayer$ } from './open';

/**
 * Sends people to Bungie to report someone in the game. We never send a report, ask who it is
 * about, or keep anything.
 */
export default function ReportPlayer() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [match, setMatch] = useState<string>();
  useEffect(
    () =>
      reportPlayer$.subscribe((e) => {
        setMatch(matchLink(e.match));
        dialog.current?.showModal();
      }),
    [],
  );
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="report-player"
      // A tap on the dark part around it
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className={styles.inside}>
        <h2 id="report-player">Report an in-game player</h2>
        <p>
          <b>
            Reports go to Bungie, not Builds Maker. We can&apos;t see them or ban anyone in Destiny.
          </b>
        </p>
        <p className={styles.note}>
          Only report if you&apos;re confident. Lag can look like cheating, and false reports can
          get your own account restricted.
        </p>
        <section>
          <h3>Report on Bungie.net</h3>
          <ol>
            {!match && <li>Open the game you played with them.</li>}
            <li>Tap the player&apos;s name. Check the &quot;Opponents Defeated&quot; tab too.</li>
            <li>Tap Report Player and pick a reason.</li>
            <li>Tap Send Report.</li>
          </ol>
          <ExternalLink className="dim-button" href={match ?? bungieLinks.history}>
            {match ? 'Open this match on Bungie.net' : 'Open your games on Bungie.net'}
          </ExternalLink>
        </section>
        <section>
          <h3>Report in the game</h3>
          <p>
            Open the Director, then Roster. Pick the player, then Details, then Report Player. For
            your last match, use Previous Results in orbit.
          </p>
        </section>
        <section>
          <h3>Send evidence of cheating</h3>
          <p>
            {match
              ? 'The form asks for a link to the match, so copy it first.'
              : 'The form asks for a link to the match. Open the game on Bungie.net and copy its address.'}
          </p>
          <div className={styles.row}>
            {match && <CopyButton text={match}>Copy match link</CopyButton>}
            <ExternalLink className="dim-button" href={bungieLinks.evidence}>
              Open Bungie&apos;s form
            </ExternalLink>
          </div>
        </section>
        <section>
          <h3>Bungie&apos;s full guide</h3>
          <ExternalLink className="dim-button" href={bungieLinks.guide}>
            Read it
          </ExternalLink>
        </section>
        <button
          type="button"
          className={styles.close}
          // It opens with the first words in view, not scrolled to a button
          autoFocus
          onClick={() => dialog.current?.close()}
        >
          Close
        </button>
      </div>
    </dialog>
  );
}
