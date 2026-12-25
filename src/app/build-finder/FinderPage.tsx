import { DestinyAccount } from 'app/accounts/destiny-account';
import { usePageTitle } from 'app/utils/hooks';

export default function FinderPage({ account }: { account: DestinyAccount }) {
  usePageTitle('Build Finder');
  return <div className="dim-page">{account.displayName}</div>;
}
