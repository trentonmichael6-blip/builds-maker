/**
 * Remixes: a build that started as a copy of someone else's. The credit is written once, when the
 * remix is posted, and nothing can change it after that. Names and titles are read from the
 * original each time, so nothing about its author is kept here.
 */
const SHOWN = 12;
const byNumber = (a, b) => a - b;
const sorted = (list) => (list ?? []).toSorted(byNumber).join();

/** What the original looked like when it was remixed. Enough to show what is different. */
const look = (body) => {
  const { loadout, details } = JSON.parse(body);
  return JSON.stringify({ loadout, details });
};

/**
 * Is something in the build really different? Order doesn't count, and neither do words, the
 * wishlist or armor stats by themselves. A roll only one of them has says nothing.
 */
export function isDifferent(was, is) {
  const items = (b) => b.loadout.equipped.toSorted((x, y) => x.hash - y.hash);
  const [a, b] = [items(was), items(is)];
  if (sorted(a.map((i) => i.hash)) !== sorted(b.map((i) => i.hash))) {
    return true;
  }
  if (sorted(was.loadout.mods) !== sorted(is.loadout.mods)) {
    return true;
  }
  const differ = (x, y) => x.length > 0 && y.length > 0 && sorted(x) !== sorted(y);
  return a.some(
    (item, n) =>
      differ(
        Object.values(item.socketOverrides ?? {}),
        Object.values(b[n].socketOverrides ?? {}),
      ) || differ(was.details?.[item.hash]?.perks ?? [], is.details?.[item.hash]?.perks ?? []),
  );
}

/** Before a remix is posted: is the original here, and did something change? */
export async function checkRemix({ q, fail }, parent, json) {
  const from = await q(
    `SELECT b.id, b.author, b.version, b.body FROM builds b JOIN users u ON u.id = b.author
     WHERE b.id = ? AND b.hidden = 0 AND u.banned = 0`,
    String(parent),
  ).first();
  if (!from) {
    fail(404, "The build you remixed isn't here anymore, so this can't be posted as its remix.");
  }
  if (!isDifferent(JSON.parse(from.body), JSON.parse(json))) {
    fail(400, 'Change something first: a weapon, a piece of armor, a mod or the subclass.');
  }
  return from;
}

export const addRemix = ({ q, now }, build, from) =>
  q(
    'INSERT INTO remixes (build, parent, version, look, created) VALUES (?, ?, ?, ?, ?)',
    build,
    from.id,
    from.version,
    look(from.body),
    now,
  );

/** On an edit. A remix can't be turned back into a copy. */
export async function checkRemixEdit({ q, fail }, build, json) {
  const r = await q('SELECT look FROM remixes WHERE build = ?', build).first();
  if (r?.look && !isDifferent(JSON.parse(r.look), JSON.parse(json))) {
    fail(400, 'With this change it is the same as the build it was remixed from.');
  }
}

/** Adds where a build came from, and what people made from it. */
export async function withRemixes({ db, q }, build) {
  const [from, made] = await db.batch([
    q(
      `SELECT r.look, r.version, b.id, b.title, b.hidden, u.id AS author, u.name, u.banned
       FROM remixes r LEFT JOIN builds b ON b.id = r.parent LEFT JOIN users u ON u.id = b.author
       WHERE r.build = ?`,
      build.id,
    ),
    q(
      `SELECT b.id, b.title, b.version, b.up, u.id AS author, u.name, COUNT(*) OVER () AS n
       FROM remixes r JOIN builds b ON b.id = r.build JOIN users u ON u.id = b.author
       WHERE r.parent = ? AND b.hidden = 0 AND u.banned = 0
       ORDER BY b.up DESC, b.created DESC LIMIT ${SHOWN}`,
      build.id,
    ),
  ]);
  const r = from.results[0];
  const here = r?.id && r.name !== null && !r.hidden && !r.banned;
  return {
    ...build,
    ...(r && {
      remix: here
        ? {
            id: r.id,
            title: r.title,
            version: r.version,
            author: { id: r.author, name: r.name },
            // Text on purpose. The browser reads it, which saves the server the work.
            was: r.look || undefined,
          }
        : { gone: true },
    }),
    ...(made.results.length && {
      remixes: {
        n: made.results[0].n,
        top: made.results.map((m) => ({
          id: m.id,
          title: m.title,
          version: m.version,
          up: m.up,
          author: { id: m.author, name: m.name },
        })),
      },
    }),
  };
}

/** A deleted build takes its own credit with it. Remixes of it stay, without its gear. */
const gone = ({ q }, which, arg) => [
  q(`DELETE FROM remixes WHERE build IN (${which})`, arg),
  q(`UPDATE remixes SET look = '', parent = '' WHERE parent IN (${which})`, arg),
];
export const forgetRemix = (ctx, build) => gone(ctx, 'SELECT ?1', build);
export const forgetRemixPerson = (ctx, user) =>
  gone(ctx, 'SELECT id FROM builds WHERE author = ?1', user);
