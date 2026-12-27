import { siteOrigin } from 'app/utils/site-origin';
import { Build, SharedLoadout } from './types';

/** The address to share. The server's page has the picture chat apps show. */
export const buildLink = (build: Pick<Build, 'id'>) =>
  $BUILDS_API_URL
    ? `${$BUILDS_API_URL}/b/${build.id}`
    : `${siteOrigin()}${$PUBLIC_PATH}builds/${build.id}`;

/** Opens the build in Destiny Item Manager, in the format its loadout links use. */
export function dimLink(build: Build, shared: SharedLoadout, name: string) {
  const loadout = {
    // DIM gives it a new one when someone saves it
    id: build.id,
    name,
    classType: build.classType,
    clearSpace: false,
    equipped: shared.equipped,
    unequipped: [],
    notes: build.summary,
    parameters: { mods: shared.mods, exoticArmorHash: shared.exoticArmorHash },
  };
  return `https://app.destinyitemmanager.com/loadouts?loadout=${encodeURIComponent(JSON.stringify(loadout))}`;
}

/** A line for a video's description. Bungie names end in a number that means nothing there. */
export const videoCredit = (build: Build) =>
  `Build: ${build.title} ${build.version} by ${build.author.name.replace(/#\d{1,4}$/, '')}, ${buildLink(build)}`;
