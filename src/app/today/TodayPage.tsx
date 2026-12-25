import { DestinyAccount } from 'app/accounts/destiny-account';
import { usePageTitle } from 'app/utils/hooks';

export default function TodayPage({ account }: { account: DestinyAccount }) {
  usePageTitle('Today');
  return <div className="dim-page">{account.displayName}</div>;
}
