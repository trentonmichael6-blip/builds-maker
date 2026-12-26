import { DestinyAccount } from 'app/accounts/destiny-account';
import { useSession } from 'app/community/client';
import { sortedStoresSelector } from 'app/inventory/selectors';
import { MatchLog, emptyLog } from 'app/matches/match-stats';
import { useLocalSetting } from 'app/utils/local-setting';
import { useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { addMatches, readResults, resultsKey } from './results';
import { ResultsState, noResults } from './stats';

export const useResults = () => useLocalSetting<ResultsState>(resultsKey, noResults)[0];

export function useCharacters() {
  const stores = useSelector(sortedStoresSelector);
  return useMemo(
    () => stores.filter((s) => !s.isVault).map((s) => ({ id: s.id, classType: s.classType })),
    [stores],
  );
}
export const useMatchLog = () => useLocalSetting<MatchLog>('bm-match-log', emptyLog)[0];

const every = 20 * 60 * 1000;

/** Adds new matches to the builds someone turned it on for, while the site is open. */
export function AutoResults({ account }: { account: DestinyAccount }) {
  const { builds } = useResults();
  const log = useMatchLog();
  const characters = useCharacters();
  const session = useSession();
  const on = Boolean(session && builds.length && characters.length);

  useEffect(() => {
    if (!on) {
      return;
    }
    const check = () => {
      if (!document.hidden && Date.now() - readResults().last > every) {
        // It tries again later by itself, so there is nothing to tell anyone
        addMatches(account, characters, log).catch(() => undefined);
      }
    };
    const first = setTimeout(check, 5000);
    const timer = setInterval(check, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [on, account, characters, log]);
  return null;
}
