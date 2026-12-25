import { DestinyAccount } from 'app/accounts/destiny-account';
import { usePageTitle } from 'app/utils/hooks';

export default function DropsPage({ account }: { account: DestinyAccount }) {
  usePageTitle('New Drops');
  return <div className="dim-page">{account.displayName}</div>;
}
