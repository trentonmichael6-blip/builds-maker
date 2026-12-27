/**
 * Posts to the owner's Discord through two webhooks: news for everyone, and bug reports for a
 * private channel. A clock runs `tick` every 10 minutes. It looks at what is in the database and
 * posts what is new, so a post that failed is simply tried again, and nothing here can break a page.
 *
 * The webhook addresses are secrets, since anyone who has one can post. They come from the server's
 * settings and are never logged, saved or sent to the site.
 */
import { settleDue } from './challenge.js';
import { UPDATES } from './updates.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Posts per hour and per day, so a flood of bug reports can't flood Discord */
const LIMITS = { news: [4, 10], bugs: [10, 40] };
const TRIES = 6;
const A_TICK = 5;
const GOLD = 0xd9b65d;

/** The address when it really is a Discord webhook, so a wrong paste can't send reports elsewhere. */
export function hookOf(env, channel) {
  const typed = (channel === 'bugs' ? env.DISCORD_BUGS_WEBHOOK : env.DISCORD_NEWS_WEBHOOK)?.trim();
  const path =
    /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com(\/api\/(?:v\d+\/)?webhooks\/\d{5,25}\/[\w-]{20,100})\/?$/.exec(
      typed ?? '',
    )?.[1];
  return path && (env.DISCORD_ORIGIN ?? 'https://discord.com') + path;
}

/** Words someone typed: no pings, no links, no formatting. */
export const safe = (text, max = 100) =>
  [
    ...String(text ?? '')
      .replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ')
      .trim(),
  ]
    .slice(0, max)
    .join('')
    .replace(/[\\`*_~|<>[\]()#-]/g, '\\$&')
    .replace(/@/g, '@\u200b')
    .replace(/:\/\//g, ':\u200b//')
    .replace(/\b(discord)\.(gg|com)/gi, '$1\u200b.$2');

/** The same for a longer text. Nothing in a code block turns into a link or a ping. */
const block = (text) =>
  `\`\`\`\n${String(text).replace(/`/g, "'").replace(/@/g, '@\u200b').slice(0, 1500)}\n\`\`\``;

const link = (words, url) => `[${words}](${url})`;
/** Everyone sees their own time zone. */
const when = (ms) => `<t:${Math.floor(ms / 1000)}:F>`;

// ---- What could be posted now. Each has a key, and a key is only ever posted once. ----

async function news({ q, env, now }) {
  const site = env.SITE_URL;
  const { results: weeks } = await q(
    `SELECT id, title, items, starts, ends, created, settled FROM challenges
     WHERE created > ?1 OR (ends > ?2 AND ends <= ?3) ORDER BY starts`,
    now - DAY,
    now - 2 * DAY,
    now + DAY,
  ).all();
  const list = [];
  for (const c of weeks) {
    const page = `${site}challenge/${c.id}`;
    // Ten minutes to fix or delete it first
    if (c.created > now - DAY && c.created <= now - 10 * MINUTE && c.ends > now) {
      const names = JSON.parse(c.items)
        .map((i) => safe(i.name, 60))
        .filter(Boolean)
        .join(', ');
      list.push({
        key: `spin ${c.id}`,
        title: 'The Exotic Wheel has spun',
        text: `**${safe(c.title)}**${names ? `\n${names}` : ''}\nPost a build that uses it and enter. ${
          c.starts > now ? `It starts ${when(c.starts)}.` : `Voting ends ${when(c.ends)}.`
        }\n${link('Open the challenge', page)}`,
      });
    }
    // Not when it is nearly over: a late reminder helps nobody
    if (c.starts <= now && c.ends - now <= DAY && c.ends - now > HOUR) {
      list.push({
        key: `last day ${c.id}`,
        title: 'Voting ends tomorrow',
        text: `Last day to vote in **${safe(c.title)}**. It ends ${when(c.ends)}.\n${link('See the builds and vote', page)}`,
      });
    }
    if (c.settled && c.ends <= now) {
      const { results: top } = await q(
        `SELECT e.place, b.id, b.title, e.up + e.fun AS points FROM challenge_entries e JOIN builds b ON b.id = e.build
         WHERE e.challenge = ? AND e.place <= 5 AND b.hidden = 0 ORDER BY e.place`,
        c.id,
      ).all();
      if (top.length) {
        list.push({
          key: `top ${c.id}`,
          title: top.length === 1 ? 'We have a winner' : `The top ${top.length} are in`,
          text: `**${safe(c.title)}**\n${top
            .map(
              (b) =>
                `${b.place}\\. ${link(safe(b.title, 60), `${site}builds/${b.id}`)}, ${b.points} ${b.points === 1 ? 'point' : 'points'}`,
            )
            .join('\n')}\n${link('Full results', page)}`,
        });
      }
    }
  }
  return list;
}

/** Waits a little after a publish, because the server goes live before the pages do. */
export const updates = ({ env, now }, all = UPDATES) =>
  now < Number(env.DEPLOYED ?? 0) + 15 * MINUTE
    ? []
    : all
        .filter((u) => Date.parse(u.date) > now - 7 * DAY)
        .toReversed()
        .map((u) => ({
          key: `update ${u.id}`,
          title: u.title,
          text: `${u.text}\n${link('Take a look', env.SITE_URL + (u.path ?? ''))}`,
        }));

/** Already cleaned of personal details when they were saved (bugs.js). */
async function reports({ q, env, now }) {
  const { results } = await q(
    `SELECT b.* FROM bugs b LEFT JOIN discord_posts d ON d.key = 'bug ' || b.id
     WHERE b.created > ? AND COALESCE(d.sent, 0) = 0 ORDER BY b.created LIMIT 20`,
    now - DAY,
  ).all();
  return results.map((b) => ({
    key: `bug ${b.id}`,
    title: 'Bug report',
    text: `${block(b.message)}\nPage: ${safe(b.page || 'not filled in', 200)}\nDevice: ${safe(b.device)}\nVersion: ${safe(b.site || 'unknown', 20)}\n${link('Owner Page', `${env.SITE_URL}owner`)}`,
  }));
}

// ---- Sending ----

const stateKey = (channel) => `discord-${channel}`;
async function stateOf(q, channel) {
  const row = await q('SELECT value FROM settings WHERE key = ?', stateKey(channel)).first();
  try {
    return JSON.parse(row?.value ?? '{}') ?? {};
  } catch {
    return {};
  }
}
const setState = (q, channel, state) =>
  q(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
    stateKey(channel),
    JSON.stringify(state),
  ).run();

/** Undefined when it worked, or { problem, wait }. Never says the address. */
async function send(hook, { title, text }) {
  let r;
  try {
    r = await fetch(`${hook}?wait=true`, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'BuildsMaker (https://github.com/trentonmichael6-blip/builds-maker, 1.0)',
      },
      body: JSON.stringify({
        username: 'Builds Maker',
        // Nothing we send may ping anyone, whatever is in the words
        allowed_mentions: { parse: [] },
        embeds: [{ title, description: text.slice(0, 4000), color: GOLD }],
      }),
    });
  } catch {
    return { problem: "Discord didn't answer." };
  }
  if (r.ok) {
    return undefined;
  }
  if (r.status === 429) {
    const said = await r.json().catch(() => ({}));
    const seconds = Number(said?.retry_after ?? r.headers.get('Retry-After'));
    return {
      problem: 'Discord asked us to slow down.',
      wait: Math.min(Math.max(seconds > 0 ? seconds * 1000 : 0, MINUTE), DAY),
    };
  }
  return {
    problem: [401, 403, 404].includes(r.status)
      ? "Discord doesn't know this webhook anymore. Make a new one and save it again."
      : `Discord said no (${r.status}).`,
    wait: r.status === 404 || r.status === 401 ? HOUR : undefined,
  };
}

async function post(ctx, channel, list) {
  const { q, env, now } = ctx;
  const hook = hookOf(env, channel);
  const state = await stateOf(q, channel);
  if (!hook || !list.length || state.until > now) {
    return;
  }
  const [hour, day] = LIMITS[channel];
  let left = A_TICK;
  for (const p of list) {
    // Claimed before it is sent, so two requests at once can't both post it
    const mine = await q(
      `INSERT INTO discord_posts (key, channel, created, tries, next, sent)
       SELECT ?1, ?2, ?3, 1, ?4, 0
       WHERE EXISTS (SELECT 1 FROM discord_posts WHERE key = ?1) OR (
         (SELECT COUNT(*) FROM discord_posts WHERE channel = ?2 AND created > ?5) < ${hour}
         AND (SELECT COUNT(*) FROM discord_posts WHERE channel = ?2 AND created > ?6) < ${day})
       ON CONFLICT (key) DO UPDATE SET tries = tries + 1, next = ?3 + tries * ${30 * MINUTE}
         WHERE sent = 0 AND next <= ?3 AND tries < ${TRIES}
       RETURNING tries`,
      p.key,
      channel,
      now,
      now + 10 * MINUTE,
      now - HOUR,
      now - DAY,
    ).first();
    if (!mine) {
      continue;
    }
    const failed = await send(hook, p);
    if (failed) {
      console.error(`Discord ${channel}: ${failed.problem}`);
      await setState(q, channel, {
        problem: failed.problem,
        at: now,
        until: now + (failed.wait ?? 0),
      });
      return;
    }
    await q('UPDATE discord_posts SET sent = ? WHERE key = ?', now, p.key).run();
    if (state.problem) {
      await setState(q, channel, {});
      state.problem = undefined;
    }
    if (!--left) {
      return;
    }
  }
}

/** Never throws, so Discord being down is nobody else's problem. */
const quietly = (what) => what.catch((e) => console.error(`Discord: ${e?.message}`));

export const tickBugs = (ctx) =>
  hookOf(ctx.env, 'bugs')
    ? quietly(reports(ctx).then((list) => post(ctx, 'bugs', list)))
    : Promise.resolve();

/** What the clock runs. */
export async function tick(ctx, all = UPDATES) {
  // Results come out on time even when nobody opens the site
  await quietly(settleDue(ctx));
  if (hookOf(ctx.env, 'news')) {
    await quietly(news(ctx).then((list) => post(ctx, 'news', [...updates(ctx, all), ...list])));
  }
  await tickBugs(ctx);
  await quietly(ctx.q('DELETE FROM discord_posts WHERE created < ?', ctx.now - 60 * DAY).run());
}

/** /discord, for the owner: GET says if both are set up, POST { channel } sends a test. */
export async function discord(ctx, key, m) {
  const { q, env, now, need, body, fail } = ctx;
  if (!need().admin) {
    fail(403, 'Only the site owner can do that.');
  }
  const channels = ['news', 'bugs'];
  if (!key && m === 'GET') {
    const all = await Promise.all(
      channels.map(async (c) => {
        const { problem } = await stateOf(q, c);
        return [c, { on: Boolean(hookOf(env, c)), problem: hookOf(env, c) ? problem : undefined }];
      }),
    );
    return Object.fromEntries(all);
  }
  if (!key && m === 'POST') {
    const { channel } = await body(200);
    if (!channels.includes(channel)) {
      fail(400, 'Pick a channel.');
    }
    const hook = hookOf(env, channel);
    if (!hook) {
      fail(400, "That webhook isn't saved yet.");
    }
    const { last } = await stateOf(q, `${channel}-test`);
    if (last > now - MINUTE) {
      fail(429, 'Wait a minute before the next test.');
    }
    await setState(q, `${channel}-test`, { last: now });
    const failed = await send(hook, {
      title: 'It works',
      text:
        channel === 'news'
          ? 'Wheel spins, reminders, results and site updates will show up here.'
          : 'Bug reports will show up here. Make sure only you can see this channel.',
    });
    await setState(q, channel, failed ? { problem: failed.problem, at: now } : {});
    if (failed) {
      fail(502, failed.problem);
    }
    return { ok: true };
  }
  return fail(404, 'Nothing here.');
}
