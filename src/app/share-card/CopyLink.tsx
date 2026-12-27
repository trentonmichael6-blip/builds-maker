import { communityOnline } from 'app/community/client';
import { showNotification } from 'app/notifications/notifications';

/** Copies a link to one of the server's pages, which show a picture when someone posts them. */
export default function CopyLink({ path }: { path: string }) {
  if (!communityOnline) {
    return null;
  }
  const link = $BUILDS_API_URL + path;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      showNotification({ type: 'success', title: 'Link copied' });
    } catch {
      showNotification({ type: 'error', title: "Couldn't copy the link", body: link });
    }
  };
  return (
    <button type="button" className="dim-button" onClick={copy}>
      Copy share link
    </button>
  );
}
