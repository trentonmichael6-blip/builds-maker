import { communityOnline } from 'app/community/client';
import CopyButton from 'app/dim-ui/CopyButton';

/** Copies a link to one of the server's pages, which show a picture when someone posts them. */
export default function CopyLink({ path }: { path: string }) {
  return communityOnline && <CopyButton text={$BUILDS_API_URL + path}>Copy share link</CopyButton>;
}
