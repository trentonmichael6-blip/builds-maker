// One-time D1 maintenance. Dry run by default. Never log links or account data.
const hosts = new Set([
  'youtube.com',
  'youtu.be',
  'twitch.tv',
  'clips.twitch.tv',
  'x.com',
  'twitter.com',
  'tiktok.com',
  'instagram.com',
  'discord.gg',
  'discord.com',
  'bsky.app',
  'kick.com',
]);

export async function upgrade(link, request = fetch) {
  if (typeof link !== 'string' || !/^http:\/\//i.test(link)) return link;
  try {
    const url = new URL(link);
    if (
      !hosts.has(url.hostname.replace(/^(www|m)\./, '')) ||
      url.username ||
      url.password ||
      url.port
    )
      return link;
    // Only public video identifiers and playback positions may leave the database.
    for (const [key, value] of url.searchParams) {
      if (!(key === 'v' && /^[\w-]{11}$/.test(value)) && !(key === 't' && /^\d+s?$/.test(value)))
        return link;
    }
    url.protocol = 'https:';
    const result = await request(url.href, {
      method: 'HEAD',
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.timeout(5000),
    });
    if (result.status === 200 && !result.redirected) return url.href;
  } catch {
    // Unreachable, invalid or redirected. Leave it unchanged.
  }
  return link;
}

export async function migrate(query, apply = false, request = fetch) {
  const totals = { checked: 0, verified: 0, changed: 0 };
  for (const [table, key, column, kind] of [
    ['profiles', 'id', 'youtube'],
    ['episodes', 'challenge', 'video'],
    ['ideas', 'id', 'video'],
    ['builds', 'id', 'body', 'body'],
    ['page_links', 'user', 'links', 'links'],
  ]) {
    let cursor = '';
    for (;;) {
      const rows = (
        await query(
          'SELECT ' +
            key +
            ' AS k, ' +
            column +
            ' AS val FROM ' +
            table +
            ' WHERE ' +
            key +
            ' > ? AND ' +
            column +
            " LIKE '%http://%' ORDER BY " +
            key +
            ' LIMIT 25',
          [cursor],
        )
      ).results;
      if (!rows.length) break;
      for (const { k, val } of rows) {
        cursor = k;
        const data = kind ? JSON.parse(val) : { url: val };
        const field = kind === 'body' ? 'video' : 'url';
        let changed = false;
        for (const item of kind === 'links' ? data : [data]) {
          if (!/^http:\/\//i.test(item[field])) continue;
          totals.checked++;
          const next = await upgrade(item[field], request);
          if (next !== item[field]) {
            totals.verified++;
            changed = true;
            item[field] = next;
          }
        }
        if (changed && apply) {
          // Compare the original value so a concurrent edit always wins.
          const result = await query(
            'UPDATE ' +
              table +
              ' SET ' +
              column +
              ' = ? WHERE ' +
              key +
              ' = ? AND ' +
              column +
              ' = ?',
            [kind ? JSON.stringify(data) : data.url, k, val],
          );
          totals.changed += result.meta.changes;
        }
      }
    }
  }
  return totals;
}

if (import.meta.main) {
  const {
    CLOUDFLARE_ACCOUNT_ID: account,
    CLOUDFLARE_API_TOKEN: token,
    D1_DATABASE_ID: db,
  } = process.env;
  if (!account || !token || !db)
    throw new Error('Missing Cloudflare account, token or D1 database ID.');
  const query = async (sql, params) => {
    const r = await fetch(
      'https://api.cloudflare.com/client/v4/accounts/' +
        encodeURIComponent(account) +
        '/d1/database/' +
        encodeURIComponent(db) +
        '/query',
      {
        method: 'POST',
        redirect: 'error',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql, params }),
      },
    );
    const data = await r.json();
    if (!r.ok || !data.success || !data.result[0].success) throw new Error('D1 query failed.');
    return data.result[0];
  };
  console.log(await migrate(query, process.argv[2] === '--apply'));
}
