import { bucketOf, weaponBuckets } from 'app/community/share-loadout';
import { Build, SharedLoadout } from 'app/community/types';
import { D2ManifestDefinitions } from 'app/destiny2/d2-definitions';
import Sheet from 'app/dim-ui/Sheet';
import { useD2Definitions } from 'app/manifest/selectors';
import { showNotification } from 'app/notifications/notifications';
import { errorMessage } from 'app/utils/errors';
import { TierType } from 'bungie-api-ts/destiny2';
import clsx from 'clsx';
import { BucketHashes } from 'data/d2/generated-enums';
import { useEffect, useState } from 'react';
import * as styles from './ShareCard.m.scss';
import { CardContent, CardItem, drawCard } from './draw-card';

const siteUrl = () => window.location.origin + $PUBLIC_PATH;

// Stat and tuning mods fill the list without saying anything about how a build plays
const dullMod =
  /^(?:[+-]|(?:Minor |Major )?(?:Weapons|Health|Class|Grenade|Super|Melee) Mod|.* Tuning$)/;

export function cardFor(
  defs: D2ManifestDefinitions,
  build: Build,
  shared: SharedLoadout,
  wishlist: boolean,
): CardContent {
  const item = (hash: number): CardItem => {
    const d = defs.InventoryItem.get(hash);
    return {
      name: d.displayProperties.name,
      detail: d.itemTypeDisplayName ?? '',
      icon: d.displayProperties.icon,
      exotic: d.inventory?.tierType === TierType.Exotic,
    };
  };
  const owned = shared.equipped.filter((i) => defs.InventoryItem.getOptional(i.hash));
  const armor = owned.find(
    (i) =>
      defs.InventoryItem.get(i.hash).itemType === 2 &&
      defs.InventoryItem.get(i.hash).inventory?.tierType === TierType.Exotic,
  )?.hash;
  const sub = owned.find((i) => bucketOf(defs, i.hash) === (BucketHashes.Subclass as number));
  const superName = Object.values(sub?.socketOverrides ?? {})
    .map((h) => defs.InventoryItem.getOptional(h))
    .find((d) => d?.plug?.plugCategoryIdentifier.endsWith('.supers'))?.displayProperties.name;

  const counts = new Map<string, number>();
  for (const h of shared.mods) {
    const name = defs.InventoryItem.getOptional(h)?.displayProperties.name;
    if (name && !dullMod.test(name)) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return {
    title: build.title,
    version: wishlist ? 'Wishlist' : build.version,
    summary: build.summary,
    tags: [build.mode, ...build.tags],
    weapons: weaponBuckets
      .map((b) => owned.find((i) => bucketOf(defs, i.hash) === b)?.hash)
      .filter((h) => h !== undefined)
      .map(item),
    exotic: armor === undefined ? undefined : item(armor),
    subclass: sub && { ...item(sub.hash), detail: superName ?? 'Subclass' },
    mods: [...counts].map(([name, n]) => (n > 1 ? `${name} x${n}` : name)),
    author: build.author.name,
    site: siteUrl().replace(/^https?:\/\/|\/$/g, ''),
  };
}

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
  const defs = useD2Definitions()!;
  const [card, setCard] = useState<{ blob: Blob; url: string }>();
  const [error, setError] = useState('');
  const fileName = `${build.title} ${wishlist ? 'Wishlist' : build.version}`
    .replace(/[^\w .-]+/g, '')
    .trim();

  useEffect(() => {
    let url = '';
    let canceled = false;
    // Inside a promise so anything thrown lands in the catch
    Promise.resolve()
      .then(() => drawCard(cardFor(defs, build, shared, wishlist)))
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
  }, [defs, build.id, build.updated, shared, wishlist]);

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
  // The server's page has the preview that chat apps show. Starter builds only live here.
  const link =
    $BUILDS_API_URL && !build.starter
      ? `${$BUILDS_API_URL}/b/${build.id}`
      : `${siteUrl()}builds/${build.id}`;

  return (
    <Sheet onClose={onClose} header={<h1 className={styles.title}>Share {build.title}</h1>}>
      <div className={styles.body}>
        {error ? (
          <p>Couldn&apos;t make the image. {error}</p>
        ) : card ? (
          <img src={card.url} alt={`Card for ${build.title}`} width={1200} height={675} />
        ) : (
          <p>Making the image…</p>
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
