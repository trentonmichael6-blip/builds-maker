import RichDestinyText from 'app/dim-ui/destiny-symbols/RichDestinyText';
import React from 'react';
import BungieImage from '../dim-ui/BungieImage';
import CollapsibleTitle from '../dim-ui/CollapsibleTitle';
import Countdown from '../dim-ui/Countdown';
import * as styles from './Vendor.m.scss';
import VendorItems from './VendorItems';
import { D2Vendor } from './d2-vendors';

export function VendorLocation({ children }: { children: React.ReactNode }) {
  return <span className={styles.location}>{children}</span>;
}

export function VendorIcon({ src }: { src: string }) {
  return <BungieImage alt="" src={src} className={styles.icon} />;
}

/**
 * An individual Vendor in the "all vendors" page. Use SingleVendor for a page that only has one vendor on it.
 */
export default function Vendor({
  vendor,
  reason,
  open,
  forceOpen,
  ownedItemHashes,
  currencyLookups,
  characterId,
}: {
  vendor: D2Vendor;
  /** Why this one is worth a visit */
  reason?: string;
  /** Starts open. Once someone opens or closes it, that is kept. */
  open: boolean;
  /** Open even if they closed it before, to show what a search found */
  forceOpen: boolean;
  ownedItemHashes?: Set<number>;
  currencyLookups: {
    [itemHash: number]: number;
  };
  characterId: string;
}) {
  const placeString = Array.from(
    new Set(
      [vendor.destination?.displayProperties.name, vendor.place?.displayProperties.name].filter(
        (n) => n?.length,
      ),
    ),
  ).join(', ');

  let refreshTime = vendor.component && new Date(vendor.component.nextRefreshDate);
  if (refreshTime?.getFullYear() === 9999) {
    refreshTime = undefined;
  }

  return (
    <div id={vendor.def.hash.toString()}>
      <CollapsibleTitle
        className={styles.title}
        title={
          <>
            <BungieImage
              alt=""
              src={
                vendor.def.displayProperties.smallTransparentIcon ||
                vendor.def.displayProperties.icon
              }
              className={styles.icon}
            />
            <div className={styles.titleDetails}>
              <div>
                <RichDestinyText text={vendor.def.displayProperties.name} />
              </div>
              <VendorLocation>{placeString}</VendorLocation>
              {reason && <span className={styles.reason}>{reason}</span>}
            </div>
          </>
        }
        extra={
          refreshTime && (
            <span className={styles.countdown}>
              {refreshTime.getTime() > Date.now() ? (
                <>
                  New stock in <Countdown endTime={refreshTime} />
                </>
              ) : (
                'New stock. Refresh to see it.'
              )}
            </span>
          )
        }
        defaultCollapsed={!open}
        forceOpen={forceOpen}
        sectionId={`d2vendor-${vendor.def.hash}`}
        // hi! this sectionId formatting matters for dispatching vendor detail api requests.
        // please modify carefully and see how it's used in vendorsNeedingComponents in loadAllVendors
      >
        <VendorItems
          vendor={vendor}
          ownedItemHashes={ownedItemHashes}
          currencyLookups={currencyLookups}
          characterId={characterId}
        />
      </CollapsibleTitle>
    </div>
  );
}
