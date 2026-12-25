import { settingSelector } from 'app/dim-api/selectors';
import { bucketsSelector, sortedStoresSelector } from 'app/inventory/selectors';
import { useIsPhonePortrait } from 'app/shell/selectors';
import { useSelector } from 'react-redux';
import PhoneStores from '../inventory-page/PhoneStores';
import BuildsMakerStores from './BuildsMakerStores';
import DesktopStores from './DesktopStores';
import { useClassicLayout } from './classic-layout';

/**
 * Display inventory and character headers for all characters and the vault.
 */
export default function Stores() {
  const stores = useSelector(sortedStoresSelector);
  const buckets = useSelector(bucketsSelector);
  const singleCharacter = useSelector(settingSelector('singleCharacter'));
  const isPhonePortrait = useIsPhonePortrait();
  const [classic, setClassic] = useClassicLayout();
  if (!stores.length || !buckets) {
    return null;
  }

  return isPhonePortrait ? (
    <PhoneStores stores={stores} buckets={buckets} singleCharacter={singleCharacter} />
  ) : !classic && stores[0].destinyVersion === 2 ? (
    <BuildsMakerStores stores={stores} buckets={buckets} onClassic={() => setClassic(true)} />
  ) : (
    <DesktopStores stores={stores} buckets={buckets} singleCharacter={singleCharacter} />
  );
}
