import { communityOnline, listBuilds, useSession } from 'app/community/client';
import { Build } from 'app/community/types';
import { useEffect, useState } from 'react';

/** The server's own limit. It has the final say. */
export const DAILY_POSTS = 5;
const DAY = 86_400_000;

const lately = (posts: Build[], now: number) => posts.filter((b) => b.created > now - DAY).length;

/** Your posted builds, newest first, and how many more fit today. Undefined until known. */
export function useMyPosts() {
  const user = useSession()?.user;
  const [found, setFound] = useState<{ posts: Build[]; left?: number }>({ posts: [] });
  const id = user?.id;
  const admin = user?.admin;
  useEffect(() => {
    let canceled = false;
    if (communityOnline && id) {
      listBuilds({ sort: 'new', mode: '', classType: '', q: '', page: 0, author: id })
        .then(({ builds }) => {
          if (!canceled) {
            setFound({
              posts: builds,
              left: admin ? undefined : Math.max(0, DAILY_POSTS - lately(builds, Date.now())),
            });
          }
        })
        // Only used for hints, so posting still works without it
        .catch(() => undefined);
    }
    return () => {
      canceled = true;
    };
  }, [id, admin]);
  return found;
}
