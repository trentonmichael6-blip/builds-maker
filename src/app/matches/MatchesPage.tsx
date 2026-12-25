import { DestinyAccount } from 'app/accounts/destiny-account';
import { usePageTitle } from 'app/utils/hooks';

export default function MatchesPage({ account }: { account: DestinyAccount }) {
  usePageTitle('Match Log');
  return <div className="dim-page">{account.displayName}</div>;
}
