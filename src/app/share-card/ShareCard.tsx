import { Build, SharedLoadout } from 'app/community/types';
import Sheet from 'app/dim-ui/Sheet';
import { showNotification } from 'app/notifications/notifications';
import { useItemDefs } from 'app/sign-in/lite-defs';
import { errorMessage } from 'app/utils/errors';
import { siteOrigin } from 'app/utils/site-origin';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import * as styles from './ShareCard.m.scss';
import { cardAlt, cardFor } from './card';
import { cardSize, drawCard } from './draw-card';

const siteUrl = () => siteOrigin() + $PUBLIC_PATH;

/** Make a picture of a build to post anywhere. */
export default function ShareCard({
  build,
  shared,
  wishlist,
  onClose,
}: {
  build: Build;
  shared: SharedLoadout;
  wishlist: boolean;
  onClose: () => void;
}) {
  const defs = useItemDefs();
  const [card, setCard] = useState<{ blob: Blob; url: string }>();
  const [error, setError] = useState('');
  const [tall, setTall] = useState(false);
  const { width, height } = cardSize(tall);
  const fileName = `${build.title} ${wishlist ? 'Wishlist' : build.version}${tall ? ' tall' : ''}`
    .replace(/[^\w .-]+/g, '')
    .trim();

  useEffect(() => {
    let url = '';
    let canceled = false;
    // Inside a promise so anything thrown lands in the catch
    Promise.resolve()
      .then(() => drawCard(cardFor(defs, build, shared, wishlist), tall))
      .then((blob) => {
        if (!canceled) {
          url = URL.createObjectURL(blob);
          setCard({ blob, url });
        }
      })
      .catch((e) => !canceled && setError(errorMessage(e)));
    return () => {
      canceled = true;
      URL.revokeObjectURL(url);
    };
    // Votes change the build object, but not the picture
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defs, build.id, build.updated, shared, wishlist, tall]);

  const shape = (label: string, on: boolean) => (
    <button
      type="button"
      aria-pressed={tall === on}
      className={clsx('dim-button', { selected: tall === on })}
      onClick={() => {
        if (tall !== on) {
          setTall(on);
          setCard(undefined);
          setError('');
        }
      }}
    >
      {label}
    </button>
  );
  const copy = async (what: string, run: () => Promise<void>, instead: string) => {
    try {
      await run();
      showNotification({ type: 'success', title: `${what} copied` });
    } catch {
      showNotification({
        type: 'error',
        title: `Couldn't copy the ${what.toLowerCase()}`,
        body: instead,
      });
    }
  };
  // The server's page has the preview that chat apps show.
  const link = $BUILDS_API_URL
    ? `${$BUILDS_API_URL}/b/${build.id}`
    : `${siteUrl()}builds/${build.id}`;

  return (
    <Sheet onClose={onClose} header={<h1 className={styles.title}>Share {build.title}</h1>}>
      <div className={styles.body}>
        <div className={styles.row} role="group" aria-label="Shape">
          {shape('Wide', false)}
          {shape('Tall, for Shorts and stories', true)}
        </div>
        {error ? (
          <p>Couldn&apos;t make the image. {error}</p>
        ) : card ? (
          <img
            className={clsx(tall && styles.tall)}
            src={card.url}
            alt={cardAlt(build, cardFor(defs, build, shared, wishlist))}
            width={width}
            height={height}
          />
        ) : (
          <p className={styles.waiting}>Making the image…</p>
        )}
        <div className={styles.row}>
          {card && (
            <>
              <a
                className={clsx('dim-button', styles.primary)}
                href={card.url}
                download={`${fileName || 'build'}.png`}
              >
                Download image
              </a>
              <button
                type="button"
                className="dim-button"
                onClick={() =>
                  copy(
                    'Image',
                    () =>
                      navigator.clipboard.write([new ClipboardItem({ 'image/png': card.blob })]),
                    'Download it instead.',
                  )
                }
              >
                Copy image
              </button>
            </>
          )}
          {!build.draft && (
            <button
              type="button"
              className="dim-button"
              onClick={() =>
                copy('Link', () => navigator.clipboard.writeText(link), `Copy it here: ${link}`)
              }
            >
              Copy link
            </button>
          )}
        </div>
        {build.draft && (
          <p>There&apos;s no link yet because this build is a draft in your browser.</p>
        )}
      </div>
    </Sheet>
  );
}
