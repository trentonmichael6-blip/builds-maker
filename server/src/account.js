/** Someone's own copy of what the server keeps about them. The list of tables is also the list of what to erase. */
import { tooMany } from './dimlink.js';

/** Name in the file -> what to read. ?1 is the person. Sessions show no key, only when they end. */
const PARTS = {
  account: 'SELECT id, name, created FROM users WHERE id = ?1',
  signIns: 'SELECT expires FROM sessions WHERE user = ?1',
  page: 'SELECT bio, youtube FROM profiles WHERE id = ?1',
  pageLinks: 'SELECT links FROM page_links WHERE user = ?1',
  channel: 'SELECT channel, checked FROM channels WHERE user = ?1',
  videos: 'SELECT id, title, published, tall, manual, hidden, pinned FROM videos WHERE owner = ?1',
  builds: 'SELECT * FROM builds WHERE author = ?1',
  olderVersions: `SELECT v.* FROM builds b JOIN build_versions v ON v.build = b.id WHERE b.author = ?1`,
  remixes: `SELECT r.build, r.parent, r.created FROM builds b JOIN remixes r ON r.build = b.id
    WHERE b.author = ?1`,
  badges: 'SELECT badge, created FROM badges WHERE user = ?1',
  badgeChoices: 'SELECT title, shown, found FROM badge_state WHERE user = ?1',
  comments:
    'SELECT id, build, parent, text, created FROM comments WHERE author = ?1 AND deleted = 0',
  votes: 'SELECT build, v AS vote, fun FROM votes WHERE user = ?1',
  commentVotes: 'SELECT comment, v AS vote FROM comment_votes WHERE user = ?1',
  follows: 'SELECT creator, created FROM follows WHERE user = ?1',
  setups: 'SELECT * FROM setups WHERE author = ?1',
  setupVotes: 'SELECT setup FROM setup_votes WHERE user = ?1',
  reports: 'SELECT target, kind, reason, created FROM reports WHERE user = ?1',
  ideas: 'SELECT * FROM ideas WHERE author = ?1',
  ideaVotes: 'SELECT idea, created FROM idea_votes WHERE user = ?1',
  challengeEntries: 'SELECT * FROM challenge_entries WHERE user = ?1',
  matches: 'SELECT * FROM build_matches WHERE user = ?1',
  destinyAccounts: 'SELECT ids, checked FROM players WHERE user = ?1',
  scoresSet: 'SELECT * FROM beat_targets WHERE user = ?1',
  scoresTried: 'SELECT * FROM beat_scores WHERE user = ?1',
  overlay: 'SELECT data, updated FROM overlays WHERE user = ?1',
  notifications: 'SELECT kind, ref, build, n, read, created FROM notes WHERE user = ?1',
  notificationSettings: 'SELECT seen, off FROM note_state WHERE user = ?1',
};

/** GET /me/data. Synced things are not in here: the page already knows how to ask for those. */
export async function myData({ db, q, me, now, fail }) {
  if (tooMany(`data ${me.id}`, now)) {
    fail(429, 'That was a lot of downloads. Wait a minute and try again.');
  }
  const names = Object.keys(PARTS);
  const rows = await db.batch(names.map((n) => q(PARTS[n], me.id)));
  return { made: now, ...Object.fromEntries(names.map((n, i) => [n, rows[i].results])) };
}

/**
 * Runs before anything of theirs is erased: takes their votes and comments out of the totals on
 * other people's things, and removes what others left on theirs.
 */
export const forgetTraces = ({ q }, user) => {
  const mine = `SELECT id FROM comments WHERE author = ?1
    OR build IN (SELECT id FROM builds WHERE author = ?1)`;
  return [
    q(
      `UPDATE builds SET (up, down, fun) =
         (SELECT up - (v = 1), down - (v = -1), fun - v.fun FROM votes v
          WHERE v.build = builds.id AND v.user = ?1)
       WHERE id IN (SELECT build FROM votes WHERE user = ?1)`,
      user,
    ),
    q(
      `UPDATE builds SET comments = comments - (SELECT COUNT(*) FROM comments c
         WHERE c.build = builds.id AND c.author = ?1 AND c.deleted = 0 AND c.hidden = 0)
       WHERE id IN (SELECT build FROM comments WHERE author = ?1)`,
      user,
    ),
    q(
      `UPDATE comments SET (up, down) =
         (SELECT comments.up - (v.v = 1), comments.down - (v.v = -1) FROM comment_votes v
          WHERE v.comment = comments.id AND v.user = ?1)
       WHERE id IN (SELECT comment FROM comment_votes WHERE user = ?1)`,
      user,
    ),
    q(
      `UPDATE setups SET helpful = helpful - 1
       WHERE id IN (SELECT setup FROM setup_votes WHERE user = ?1)`,
      user,
    ),
    q(
      `DELETE FROM reports WHERE target IN (${mine} UNION ALL SELECT id FROM builds WHERE author = ?1
         UNION ALL SELECT id FROM setups WHERE author = ?1)`,
      user,
    ),
    q(`DELETE FROM comment_votes WHERE comment IN (${mine})`, user),
  ];
};
