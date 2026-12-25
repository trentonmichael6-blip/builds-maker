import { DestinyAccount } from 'app/accounts/destiny-account';
import { getDefinitions } from 'app/destiny2/d2-definitions';
import { useLoadStores } from 'app/inventory/store/hooks';
import { useD2Definitions } from 'app/manifest/selectors';
import { useThunkDispatch } from 'app/store/thunk-dispatch';
import { convertToError } from 'app/utils/errors';
import { useEffect, useState } from 'react';

/**
 * For pages that work signed in or out. Signed in, it loads the person's gear. Signed out,
 * it only loads the public item database, so names and pictures show.
 */
export function usePageReady(account: DestinyAccount | undefined) {
  const dispatch = useThunkDispatch();
  const loaded = useLoadStores(account);
  const defs = useD2Definitions();
  const [error, setError] = useState<Error>();
  const signedOut = !account;
  useEffect(() => {
    if (signedOut) {
      dispatch(getDefinitions()).catch((e) => setError(convertToError(e)));
    }
  }, [dispatch, signedOut]);
  if (error) {
    // The page's error boundary shows this
    throw error;
  }
  return (account ? loaded : true) ? defs : undefined;
}
