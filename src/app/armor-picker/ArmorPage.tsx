/* eslint css-modules/no-unused-class: off -- the armor picker files share one stylesheet */
import { DestinyAccount } from 'app/accounts/destiny-account';
import ShowPageLoading from 'app/dim-ui/ShowPageLoading';
import { t } from 'app/i18next-t';
import { currentStoreSelector, sortedStoresSelector } from 'app/inventory/selectors';
import { useLoadStores } from 'app/inventory/store/hooks';
import { useD2Definitions } from 'app/manifest/selectors';
import { usePageTitle } from 'app/utils/hooks';
import clsx from 'clsx';
import { useState } from 'react';
import { useSelector } from 'react-redux';
import * as styles from './ArmorPage.m.scss';
import CleanUp from './CleanUp';
import Picker from './Picker';

export default function ArmorPage({ account }: { account: DestinyAccount }) {
  usePageTitle('Armor Picker');
  const loaded = useLoadStores(account);
  const defs = useD2Definitions();
  const stores = useSelector(sortedStoresSelector).filter((s) => !s.isVault);
  const current = useSelector(currentStoreSelector);
  const [tab, setTab] = useState<'pick' | 'clean'>('pick');
  const [storeId, setStoreId] = useState<string>();
  const store = stores.find((s) => s.id === storeId) ?? current;

  if (!loaded || !defs || !store) {
    return <ShowPageLoading message={t('Loading.Profile')} />;
  }

  return (
    <div className={clsx('dim-page', styles.page)}>
      <h1>Armor Picker</h1>
      <div className={styles.row}>
        <button
          type="button"
          aria-pressed={tab === 'pick'}
          className={clsx('dim-button', { selected: tab === 'pick' })}
          onClick={() => setTab('pick')}
        >
          Pick a set
        </button>
        <button
          type="button"
          aria-pressed={tab === 'clean'}
          className={clsx('dim-button', { selected: tab === 'clean' })}
          onClick={() => setTab('clean')}
        >
          Clean up
        </button>
        {stores.length > 1 && (
          <select
            aria-label="Character"
            value={store.id}
            onChange={(e) => setStoreId(e.target.value)}
          >
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.className}
              </option>
            ))}
          </select>
        )}
      </div>
      {tab === 'pick' ? (
        <Picker key={store.id} store={store} />
      ) : (
        <CleanUp classType={store.classType} />
      )}
    </div>
  );
}
