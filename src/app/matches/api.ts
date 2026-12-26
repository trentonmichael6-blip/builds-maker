import { DestinyAccount } from 'app/accounts/destiny-account';
import {
  authenticatedHttpClient,
  unauthenticatedHttpClient,
} from 'app/bungie-api/bungie-service-helper';
import { DimError } from 'app/utils/dim-error';
import { errorMessage } from 'app/utils/errors';
import {
  DestinyActivityModeType,
  PlatformErrorCodes,
  getActivityHistory,
  getPostGameCarnageReport,
} from 'bungie-api-ts/destiny2';
import { Match, WeaponKills, toMatch } from './match-stats';

const pageSize = 50;
/** Never ask Bungie for more than this many pages per character in one go */
const maxPages = 4;

export type ModeFilter = 'pvp' | 'pve' | 'all';
const modeTypes = {
  pvp: DestinyActivityModeType.AllPvP,
  pve: DestinyActivityModeType.AllPvE,
  all: DestinyActivityModeType.None,
};

/** Recent matches for every character, newest first, going back at least to `since` when possible. */
export async function loadMatches(
  account: DestinyAccount,
  characterIds: string[],
  filter: ModeFilter,
  since?: number,
  count = pageSize,
): Promise<Match[]> {
  const perCharacter = await Promise.all(
    characterIds.map(async (characterId) => {
      const matches: Match[] = [];
      for (let page = 0; page < maxPages; page++) {
        const { Response } = await getActivityHistory(authenticatedHttpClient, {
          characterId,
          destinyMembershipId: account.membershipId,
          membershipType: account.originalPlatformType,
          mode: modeTypes[filter],
          count,
          page,
        });
        // Bungie leaves the list out completely when there is nothing to show
        const list = (Response?.activities ?? []).map(toMatch);
        matches.push(...list);
        if (list.length < count || !since || list.at(-1)!.time < since) {
          break;
        }
      }
      return matches;
    }),
  );
  return perCharacter.flat().sort((a, b) => b.time - a.time);
}

const reports = new Map<string, Promise<WeaponKills[]>>();

/** What this player got kills with in one match, best first. */
export function loadWeapons(matchId: string, membershipId: string): Promise<WeaponKills[]> {
  let report = reports.get(matchId);
  if (!report) {
    report = getPostGameCarnageReport(unauthenticatedHttpClient, { activityId: matchId }).then(
      ({ Response }) => {
        const kills = new Map<number, WeaponKills>();
        // Someone who left and came back has more than one entry
        for (const entry of Response?.entries ?? []) {
          if (entry.player.destinyUserInfo.membershipId !== membershipId) {
            continue;
          }
          for (const w of entry.extended?.weapons ?? []) {
            const sofar = kills.get(w.referenceId) ?? { hash: w.referenceId, kills: 0, precise: 0 };
            sofar.kills += w.values.uniqueWeaponKills?.basic.value ?? 0;
            sofar.precise += w.values.uniqueWeaponPrecisionKills?.basic.value ?? 0;
            kills.set(w.referenceId, sofar);
          }
        }
        return [...kills.values()].filter((w) => w.kills).sort((a, b) => b.kills - a.kills);
      },
    );
    // Let a failed one be tried again
    report.catch(() => reports.delete(matchId));
    reports.set(matchId, report);
  }
  return report;
}

export function explainError(e: unknown) {
  if (
    e instanceof DimError &&
    e.bungieErrorCode() === PlatformErrorCodes.DestinyPrivacyRestriction
  ) {
    return 'Your match history is private. On Bungie.net, open Settings, then Privacy, and turn on showing your Destiny game activity.';
  }
  return errorMessage(e);
}
