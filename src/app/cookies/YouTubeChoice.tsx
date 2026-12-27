import { useId } from 'react';
import { useConsent } from './consent';

/** "Always allow YouTube". Off until someone turns it on, and turning it off stops any video. */
export default function YouTubeChoice({ className }: { className?: string }) {
  const { allowed, answer } = useConsent('youtube');
  const id = useId();
  return (
    <label className={className} htmlFor={id}>
      <input id={id} type="checkbox" checked={allowed} onChange={(e) => answer(e.target.checked)} />
      Always allow YouTube
    </label>
  );
}
