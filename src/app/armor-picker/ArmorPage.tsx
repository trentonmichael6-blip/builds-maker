import { DestinyAccount } from 'app/accounts/destiny-account';
import { usePageTitle } from 'app/utils/hooks';

export default function ArmorPage({ account }: { account: DestinyAccount }) {
  usePageTitle('Armor Picker');
  return <div className="dim-page">{account.displayName}</div>;
}
