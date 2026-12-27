/**
 * Community API for Builds Maker: builds, votes, comments and reports.
 * Runs on a Cloudflare Worker with a D1 database.
 *
 * Sign-in: the site sends the visitor's Bungie.net access token once. We ask
 * Bungie.net who it belongs to, then hand back our own session token. The Bungie
 * token is never stored or logged. Getting that token in the first place is in signin.js.
 */
import { waitUntil } from 'cloudflare:workers';
import { forgetTraces, myData } from './account.js';
import { accuses } from './accuse.js';
import { WORN, badgeName } from './badge-list.js';
import { badges, checkBadges, checkSome, forgetBadges } from './badges.js';
import { beat, forgetBeat, forgetBeatPerson } from './beat.js';
import {
  RESERVED,
  beginner,
  forgetBeginner,
  forgetBeginnerPerson,
  markBeginner,
  recheck,
} from './beginner.js';
import { bugs } from './bugs.js';
import {
  banEntries,
  challenge,
  checkEdit,
  feature,
  hub,
  mark,
  overview,
  placeAgain,
  settleDue,
  weeksOf,
} from './challenge.js';
import { dimLink, tooMany } from './dimlink.js';
import { discord, tick, tickBugs } from './discord.js';
import {
  DEVICES,
  NEW,
  SAFE,
  checkBuildLinks,
  checkLinks,
  checkReport,
  notTrapped,
  saveBuild,
  saveComment,
  slowDown,
} from './guard.js';
import { onlyHttps, refuseHttp, stayOnHttps } from './https.js';
import { banIdeas, forgetIdeaBuild, forgetIdeas, ideas } from './ideas.js';
import {
  forgetBuild,
  forgetComment,
  forgetIdea,
  forgetPerson,
  notes,
  onComment,
  onFollow,
  onPost,
  onRemix,
  onVotes,
} from './notify.js';
import { forgetOverlay, overlay } from './overlay.js';
import { changesPages, publicChanged } from './public/data.js';
import { publicPage, publicVisit } from './public/index.js';
import { forgetPreviews, forgetPreviewsPerson } from './public/previews.js';
import { best, hot } from './rank.js';
import {
  addRemix,
  checkRemix,
  checkRemixEdit,
  forgetRemix,
  forgetRemixPerson,
  withRemixes,
} from './remix.js';
import { buildsOf, forgetMatches, forgetResults, results, tally, withStats } from './results.js';
import { searchList } from './search.js';
import { parseSetup, setupOut } from './setups.js';
import { isSignIn, signIn } from './signin.js';
import { countBuild, countOpen, posts, stats, visitPage } from './stats.js';
import { MAX_BYTES, MAX_ROWS, PUSH, readChanges } from './sync.js';
import { forgetTested, forgetTestedPerson, honors, season, tested } from './tested.js';
import { count, forgetTraffic, home, links, videos } from './traffic.js';
import { forgetVersions, forgetVersionsPerson, keepVersion, versions } from './versions.js';
import { wheel } from './wheel.js';

const DAY = 86_400_000;
const MODES = ['PvP', 'PvE', 'Raid', 'Dungeon', 'Gambit', 'Any'];
const SORTS = { popular: 'hot', best: 'best', fun: 'fun', new: 'created', results: 'results' };
const PAGE = 24;
const HIDE_AT = 3;

class Fail extends Error {
  /** `field` is the name of the box on the site's form that has to be fixed */
  constructor(status, message, field) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

const fail = (status, message, field) => {
  throw new Fail(status, message, field);
};

const id = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16);
const sha = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

/** Which box on the form each of these is */
const FIELDS = {
  'The name': 'title',
  'The title': 'title',
  'The idea': 'title',
  'The version': 'version',
  'The short description': 'summary',
  'How to play it': 'howTo',
  'Why it works': 'why',
  Strengths: 'strengths',
  Weaknesses: 'weaknesses',
  Swaps: 'swaps',
  'A tag': 'tags',
  'What changed': 'changes',
  'The video link': 'video',
  'The details': 'text',
  'The comment': 'text',
  'The build link': 'build',
  'The reason': 'reason',
  'The rules': 'rules',
  'What went wrong': 'message',
  'The page': 'page',
  'The notes': 'notes',
  'The note': 'label',
  'The bio': 'bio',
  'The YouTube link': 'youtube',
  'The channel link': 'url',
};

function text(value, max, name, required = false) {
  if (value === undefined || value === null) {
    value = '';
  }
  if (typeof value !== 'string') {
    throw new Fail(400, `${name} must be text.`, FIELDS[name]);
  }
  // Drop control characters and ones nobody can see, keep line breaks. Joiners stay, emoji need them.
  // eslint-disable-next-line no-control-regex
  value = value
    .replace(
      /[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u200b\u200e\u200f\u2028\u2029\u2060\u2066-\u2069\ufeff]/g,
      '',
    )
    .trim();
  if (required && !value) {
    throw new Fail(400, `${name} is missing.`, FIELDS[name]);
  }
  if (value.length > max) {
    throw new Fail(400, `${name} is too long. The limit is ${max} characters.`, FIELDS[name]);
  }
  return value;
}

/** Keep only the parts of a loadout other people need. Item instance IDs never leave the browser. */
function cleanLoadout(l) {
  if (!l) {
    return undefined;
  }
  const num = (n) => Number.isInteger(n) && n > 0 && n <= 0xffffffff;
  const items = (list) =>
    (Array.isArray(list) ? list : [])
      .filter((i) => num(i?.hash))
      .slice(0, 20)
      .map((i) => {
        const o = { hash: i.hash };
        const so = Object.entries(i.socketOverrides ?? {}).filter(
          ([k, v]) => /^\d{1,2}$/.test(k) && num(v),
        );
        if (so.length) {
          o.socketOverrides = Object.fromEntries(so.slice(0, 20));
        }
        return o;
      });
  const equipped = items(l.equipped);
  if (!equipped.length) {
    throw new Fail(400, 'That loadout has no items in it.');
  }
  return {
    equipped,
    mods: (Array.isArray(l.mods) ? l.mods : []).filter(num).slice(0, 60),
    exoticArmorHash: num(l.exoticArmorHash) ? l.exoticArmorHash : undefined,
  };
}

function cleanDetails(d) {
  const out = {};
  for (const [hash, v] of Object.entries(d ?? {}).slice(0, 24)) {
    if (!/^\d{1,10}$/.test(hash) || typeof v !== 'object' || !v) {
      continue;
    }
    const o = {};
    if (Array.isArray(v.perks)) {
      o.perks = v.perks.filter((n) => Number.isInteger(n) && n > 0).slice(0, 8);
    }
    if (v.stats && typeof v.stats === 'object') {
      o.stats = Object.fromEntries(
        Object.entries(v.stats)
          .filter(([k, n]) => /^\d{1,10}$/.test(k) && Number.isInteger(n) && n >= -50 && n <= 200)
          .slice(0, 6),
      );
    }
    out[hash] = o;
  }
  return out;
}

function parseBuild(b, canVideo) {
  const video = text(b.video, 200, 'The video link');
  onlyHttps(video, fail);
  if (
    video &&
    !/^https:\/\/(www\.)?(youtube\.com|youtu\.be|twitch\.tv|clips\.twitch\.tv)\//.test(video)
  ) {
    throw new Fail(400, 'The video link has to be a YouTube or Twitch link.', 'video');
  }
  if (video && !canVideo) {
    throw new Fail(
      403,
      'Only creators can add a video. Remove the link to post this build.',
      'video',
    );
  }
  const body = {
    summary: text(b.summary, 240, 'The short description', true),
    howTo: text(b.howTo, 6000, 'How to play it', true),
    why: text(b.why, 3000, 'Why it works'),
    strengths: text(b.strengths, 800, 'Strengths'),
    weaknesses: text(b.weaknesses, 800, 'Weaknesses'),
    swaps: text(b.swaps, 2000, 'Swaps'),
    video,
    loadout: cleanLoadout(b.loadout),
    wishlist: cleanLoadout(b.wishlist),
    details: cleanDetails(b.details),
    wishlistDetails: cleanDetails(b.wishlistDetails),
    // For link previews. The picture can only be one of Bungie's own.
    gear: (Array.isArray(b.gear) ? b.gear : []).map((g) => text(g, 60, 'An item name')).slice(0, 9),
    preview: /^\/common\/destiny2_content\/screenshots\/\w+\.jpg$/.test(b.preview ?? '')
      ? b.preview
      : undefined,
  };
  if (!body.loadout) {
    throw new Fail(400, 'Pick a loadout for this build.');
  }
  const mode = MODES.includes(b.mode) ? b.mode : 'Any';
  const cls = [0, 1, 2].includes(b.classType) ? b.classType : 3;
  const tags = (Array.isArray(b.tags) ? b.tags : [])
    .map((t) => text(t, 24, 'A tag'))
    .filter((t) => /^[\w' -]+$/.test(t) && !RESERVED.test(t))
    .slice(0, 6);
  const title = text(b.title, 60, 'The name', true);
  const json = JSON.stringify(body);
  if (json.length > 40_000) {
    throw new Fail(400, 'That build is too big to save.');
  }
  return {
    title,
    mode,
    cls,
    tags,
    version: text(b.version, 10, 'The version') || '1.0',
    json,
    search: `${title} ${tags.join(' ')} ${text(b.itemNames, 600, 'Item names')}`.toLowerCase(),
  };
}

const card = (r) => ({
  id: r.id,
  title: r.title,
  mode: r.mode,
  classType: r.class,
  tags: JSON.parse(r.tags),
  version: r.version,
  created: r.created,
  updated: r.updated,
  up: r.up,
  down: r.down,
  fun: r.fun,
  comments: r.comments,
  hidden: Boolean(r.hidden),
  author: {
    id: r.author,
    name: r.name,
    creator: Boolean(r.creator),
    title: badgeName(r.worn),
  },
  myVote: r.my_v ?? 0,
  myFun: Boolean(r.my_fun),
  ...JSON.parse(r.body),
});

async function handle(req, env) {
  const db = env.DB;
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/$/, '').split('/').slice(1);
  const now = Date.now();
  const q = (sql, ...args) => db.prepare(sql).bind(...args);
  const body = async (max = 60_000) => {
    const raw = await req.text();
    if (raw.length > max) {
      throw new Fail(413, 'That is too big to save.');
    }
    let sent;
    try {
      sent = JSON.parse(raw || '{}');
    } catch {}
    if (typeof sent !== 'object' || !sent) {
      throw new Fail(400, 'That request was not readable.');
    }
    return sent;
  };

  // Who is asking
  let me;
  const bearer = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1];
  if (bearer) {
    me = await q(
      'SELECT u.id, u.name, u.banned, u.created FROM sessions s JOIN users u ON u.id = s.user WHERE s.hash = ? AND s.expires > ?',
      await sha(bearer),
      now,
    ).first();
    if (me) {
      me.admin = Boolean(env.ADMIN_ID) && me.id === env.ADMIN_ID;
      me.creator =
        me.admin || Boolean(await q('SELECT id FROM creators WHERE id = ?', me.id).first());
    }
  }
  const signedIn = () => {
    if (!me) {
      throw new Fail(401, 'Sign in again to do that.');
    }
  };
  const need = () => {
    signedIn();
    if (me.banned) {
      throw new Fail(403, 'This account can no longer post here.');
    }
    return me;
  };
  const [root, key, sub] = path;
  const m = req.method;

  const ctx = { db, q, env, me, now, need, body, text, fail, id, card };
  const ip = req.headers.get('CF-Connecting-IP') ?? '';
  // Signing out. The key stops working here too, not only in the browser that forgets it.
  if (root === 'auth' && m === 'DELETE') {
    if (bearer) {
      await q('DELETE FROM sessions WHERE hash = ?', await sha(bearer)).run();
    }
    return { ok: true };
  }

  if (m !== 'GET' && m !== 'HEAD') {
    slowDown(ctx, ip);
  }
  if (root === 'notes') {
    return notes(ctx, key, m);
  }
  if (root === 'challenge') {
    return challenge(ctx, key, sub, m);
  }
  if (root === 'search' && !key && m === 'GET') {
    return searchList(ctx);
  }
  if (root === 'hub' && m === 'GET') {
    return hub(ctx);
  }
  if (root === 'feature' && key && m === 'POST') {
    return feature(ctx, key);
  }
  if (root === 'owner' && m === 'GET') {
    return overview(ctx);
  }
  if (root === 'wheel') {
    return wheel(ctx, key, sub, m);
  }
  if (root === 'tested') {
    return tested({ ...ctx, params: url.searchParams }, key, sub, m);
  }
  if (root === 'season' && m === 'GET') {
    return season(ctx, key);
  }
  if (root === 'home' && !key && m === 'GET') {
    return home(ctx);
  }
  if (root === 'videos') {
    return videos(ctx, key, sub, m);
  }
  if (root === 'beginner' && !sub) {
    return beginner(ctx, key, m);
  }
  if (root === 'discord') {
    return discord(ctx, key, m);
  }
  if (root === 'stats' && !key && m === 'GET') {
    return stats(ctx);
  }
  if (root === 'posts') {
    return posts(ctx, key, sub, m);
  }
  if (root === 'links') {
    return links(ctx, key, sub, m, ip);
  }
  if (root === 'count' && !key && m === 'POST') {
    return count(ctx, ip);
  }
  if (root === 'results' && key && !sub) {
    return results(ctx, key, m);
  }
  if (root === 'overlay') {
    return overlay(ctx, key, sub, m);
  }
  if (root === 'versions' && key) {
    let version = sub;
    try {
      version = sub && decodeURIComponent(sub);
    } catch {
      fail(400, 'That address is not readable.');
    }
    return versions(ctx, key, version, m);
  }
  if (root === 'badges') {
    return badges({ ...ctx, params: url.searchParams }, key, sub, m);
  }
  if (root === 'ideas') {
    return ideas({ ...ctx, params: url.searchParams }, key, sub, m);
  }
  if (root === 'beat') {
    return beat(ctx, key, sub, m);
  }
  if (root === 'bugs') {
    const done = await bugs(ctx, key, m, ip);
    if (m === 'POST') {
      waitUntil(tickBugs(ctx));
    }
    return done;
  }
  if (root === 'dimlink' && m === 'GET') {
    return dimLink(url.searchParams.get('url'), ip, Fail);
  }

  if (root === 'auth' && m === 'POST') {
    // Cloudflare always says where a request is from. Only a local copy has none.
    if (ip && tooMany(`auth ${ip}`, now, 20)) {
      throw new Fail(429, 'Too many sign-ins from here. Wait a minute and try again.');
    }
    const { token } = await body();
    if (typeof token !== 'string' || token.length > 4000) {
      throw new Fail(400, 'No sign-in was sent.');
    }
    const r = await fetch(
      `${env.BUNGIE_ORIGIN ?? 'https://www.bungie.net'}/Platform/User/GetMembershipsForCurrentUser/`,
      {
        headers: {
          'X-API-Key': env.WEB_API_KEY,
          Authorization: `Bearer ${token}`,
          Origin: env.SITE_ORIGIN.split(',')[0],
          'User-Agent': 'BuildsMaker (+https://github.com/trentonmichael6-blip/builds-maker)',
        },
      },
    );
    const data = await r.json().catch(() => undefined);
    const u = data?.Response?.bungieNetUser;
    if (!r.ok || data?.ErrorCode !== 1 || !u?.membershipId) {
      throw new Fail(401, "Bungie.net didn't confirm that sign-in.");
    }
    const name = String(u.uniqueName || u.displayName || 'Guardian').slice(0, 40);
    const session = id() + id() + id();
    await db.batch([
      q(
        'INSERT INTO users (id, name, created) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name',
        u.membershipId,
        name,
        now,
      ),
      q('DELETE FROM sessions WHERE user = ? AND expires < ?', u.membershipId, now),
      q(
        'INSERT INTO sessions (hash, user, expires) VALUES (?, ?, ?)',
        await sha(session),
        u.membershipId,
        now + 30 * DAY,
      ),
      q(
        `DELETE FROM sessions WHERE user = ?1 AND hash NOT IN
           (SELECT hash FROM sessions WHERE user = ?1 ORDER BY expires DESC, rowid DESC LIMIT ${DEVICES})`,
        u.membershipId,
      ),
    ]);
    return {
      session,
      user: {
        id: u.membershipId,
        name,
        admin: Boolean(env.ADMIN_ID) && u.membershipId === env.ADMIN_ID,
      },
    };
  }

  if (root === 'me' && !key && m === 'GET') {
    need();
    return { id: me.id, name: me.name, admin: me.admin, creator: me.creator };
  }

  if (root === 'me' && key === 'data' && !sub && m === 'GET') {
    signedIn();
    return myData(ctx);
  }

  if (root === 'me' && !key && m === 'PUT') {
    need();
    if (!me.creator) {
      throw new Fail(403, 'Only creators can fill in a page.');
    }
    const p = await body();
    const youtube = text(p.youtube, 120, 'The YouTube link');
    onlyHttps(youtube, fail);
    if (
      youtube &&
      !/^https:\/\/(www\.)?youtube\.com\/(@[\w.-]+|channel\/[\w-]+|c\/[\w-]+)\/?$/.test(youtube)
    ) {
      throw new Fail(
        400,
        'Use the link to your channel, like https://youtube.com/@name',
        'youtube',
      );
    }
    await q(
      'INSERT INTO profiles (id, bio, youtube) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET bio = excluded.bio, youtube = excluded.youtube',
      me.id,
      text(p.bio, 300, 'The bio'),
      youtube,
    ).run();
    return { ok: true };
  }

  if (root === 'sync' && m === 'DELETE') {
    need();
    await db.batch([
      q('DELETE FROM sync WHERE user = ?', me.id),
      q('DELETE FROM sync_state WHERE user = ?', me.id),
    ]);
    return { ok: true };
  }

  if (root === 'sync' && m === 'POST') {
    need();
    const p = await body(1_600_000);
    const since = Number.isInteger(p.since) && p.since > 0 ? p.since : 0;
    const changes = readChanges(p.changes);
    if (typeof changes === 'string') {
      throw new Fail(400, changes);
    }
    const state = await q('SELECT rev FROM sync_state WHERE user = ?', me.id).first();
    if (since > (state?.rev ?? 0)) {
      // The saved copy was erased, or this is a different server. Start over.
      return { rev: 0, reset: true, rows: [] };
    }
    if (!changes.length && since === (state?.rev ?? 0)) {
      return { rev: since, rows: [] };
    }
    if (changes.length) {
      const size = await q(
        'SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(value)), 0) AS bytes FROM sync WHERE user = ?',
        me.id,
      ).first();
      const adding = changes.reduce((n, c) => n + c[2].length, 0);
      if (size.n + changes.length > MAX_ROWS || size.bytes + adding > MAX_BYTES) {
        throw new Fail(413, 'Your sync space is full. Delete some old loadouts or drafts.');
      }
    }
    // One transaction, so a push is never half seen by another browser
    const results = await db.batch([
      ...(changes.length
        ? [
            q(
              'INSERT INTO sync_state (user, rev) VALUES (?, 1) ON CONFLICT (user) DO UPDATE SET rev = rev + 1',
              me.id,
            ),
            q(PUSH, me.id, JSON.stringify(changes), since, p.first ? 1 : 0),
          ]
        : []),
      q('SELECT rev FROM sync_state WHERE user = ?', me.id),
      q(
        `SELECT kind, key, value FROM sync WHERE user = ?1 AND rev > ?2
         AND (?3 = 0 OR rev < (SELECT rev FROM sync_state WHERE user = ?1))`,
        me.id,
        since,
        changes.length ? 1 : 0,
      ),
    ]);
    return {
      rev: results.at(-2).results[0]?.rev ?? 0,
      rows: results.at(-1).results.map((r) => ({ ...r, value: r.value || null })),
    };
  }

  if (root === 'users' && key && !sub && m === 'GET') {
    const u = await q(
      `SELECT u.id, u.name, ${WORN}, p.bio, p.youtube,
         (u.id = ?2 OR EXISTS (SELECT 1 FROM creators WHERE id = u.id)) AS creator,
         (SELECT COUNT(*) FROM follows WHERE creator = u.id) AS followers,
         EXISTS (SELECT 1 FROM follows WHERE creator = u.id AND user = ?3) AS following,
         (SELECT COUNT(*) FROM builds WHERE author = u.id AND hidden = 0) AS builds,
         (SELECT COALESCE(SUM(up), 0) FROM builds WHERE author = u.id AND hidden = 0) AS up,
         (SELECT COUNT(*) FROM challenge_entries WHERE user = u.id AND place = 1) AS wins
       FROM users u LEFT JOIN profiles p ON p.id = u.id WHERE u.id = ?1 AND u.banned = 0`,
      key,
      env.ADMIN_ID ?? '',
      me?.id ?? '',
    ).first();
    if (!u) {
      throw new Fail(404, "That person isn't here.");
    }
    const { tops, videos: filmed } = await honors(ctx, key);
    const { worn, ...person } = u;
    return {
      ...person,
      title: badgeName(worn),
      tops,
      filmed,
      // Someone who is no longer a creator keeps their builds, not their page text
      bio: u.creator ? (u.bio ?? '') : '',
      youtube: u.creator ? (u.youtube ?? '') : '',
      creator: Boolean(u.creator),
      following: Boolean(u.following),
    };
  }

  if (root === 'users' && key && sub === 'follow' && m === 'POST') {
    need();
    if (key === me.id) {
      throw new Fail(400, "You can't follow yourself.");
    }
    const { on } = await body();
    if (on) {
      const target = await q('SELECT id FROM users WHERE id = ? AND banned = 0', key).first();
      if (!target) {
        throw new Fail(404, "That person isn't here.");
      }
      const n = await q('SELECT COUNT(*) AS n FROM follows WHERE user = ?', me.id).first();
      if (n.n >= 500) {
        throw new Fail(400, 'You can follow up to 500 people.');
      }
      await q(
        'INSERT OR IGNORE INTO follows (user, creator, created) VALUES (?, ?, ?)',
        me.id,
        key,
        now,
      ).run();
    } else {
      await q('DELETE FROM follows WHERE user = ? AND creator = ?', me.id, key).run();
    }
    await db.batch(onFollow(ctx, key, Boolean(on)));
    const n = await q('SELECT COUNT(*) AS n FROM follows WHERE creator = ?', key).first();
    return { following: Boolean(on), followers: n.n };
  }

  // The site owner decides who can add videos
  if (root === 'creators' && key && m === 'POST') {
    need();
    if (!me.admin) {
      throw new Fail(403, 'Only the site owner can do that.');
    }
    const { on } = await body();
    await (
      on
        ? q('INSERT OR IGNORE INTO creators (id, created) VALUES (?, ?)', key, now)
        : q('DELETE FROM creators WHERE id = ?', key)
    ).run();
    return { ok: true };
  }

  if (root === 'me' && !key && m === 'DELETE') {
    // Erase everything about this person. A banned one can do this too.
    signedIn();
    await settleDue(ctx);
    const mine = await q('SELECT build AS b FROM votes WHERE user = ?', me.id).all();
    const cb = await q('SELECT DISTINCT build AS b FROM comments WHERE author = ?', me.id).all();
    const played = await buildsOf(ctx, me.id);
    const weeks = await weeksOf(ctx, { user: me.id });
    const touched = [...new Set([...mine.results, ...cb.results].map((r) => r.b))];
    // One batch, so it all goes or nothing does. It also counts as one query, and 50 is the most.
    await db.batch([
      ...forgetTraces(ctx, me.id),
      ...forgetPerson(ctx, me.id),
      ...forgetMatches(ctx, me.id),
      ...forgetTestedPerson(ctx, me.id),
      ...forgetTraffic(ctx, me.id),
      ...forgetOverlay(ctx, me.id),
      ...forgetIdeas(ctx, me.id),
      ...forgetBeatPerson(ctx, me.id),
      ...forgetVersionsPerson(ctx, me.id),
      ...forgetBeginnerPerson(ctx, me.id),
      ...forgetPreviewsPerson(ctx, me.id),
      ...forgetRemixPerson(ctx, me.id),
      ...forgetBadges(ctx, me.id),
      q('DELETE FROM build_matches WHERE build IN (SELECT id FROM builds WHERE author = ?)', me.id),
      q('DELETE FROM build_stats WHERE build IN (SELECT id FROM builds WHERE author = ?)', me.id),
      q('DELETE FROM challenge_entries WHERE user = ?', me.id),
      q('DELETE FROM featured WHERE build IN (SELECT id FROM builds WHERE author = ?)', me.id),
      q('DELETE FROM comments WHERE build IN (SELECT id FROM builds WHERE author = ?)', me.id),
      q('DELETE FROM votes WHERE build IN (SELECT id FROM builds WHERE author = ?)', me.id),
      q('DELETE FROM builds WHERE author = ?', me.id),
      q("UPDATE comments SET text = '', deleted = 1, author = 'deleted' WHERE author = ?", me.id),
      q('DELETE FROM votes WHERE user = ?', me.id),
      q('DELETE FROM comment_votes WHERE user = ?', me.id),
      q('DELETE FROM reports WHERE user = ?', me.id),
      q('DELETE FROM sessions WHERE user = ?', me.id),
      q('DELETE FROM creators WHERE id = ?', me.id),
      q('DELETE FROM profiles WHERE id = ?', me.id),
      q('DELETE FROM follows WHERE user = ? OR creator = ?', me.id, me.id),
      q('DELETE FROM setup_votes WHERE setup IN (SELECT id FROM setups WHERE author = ?)', me.id),
      q('DELETE FROM setup_votes WHERE user = ?', me.id),
      q('DELETE FROM setups WHERE author = ?', me.id),
      q('DELETE FROM sync WHERE user = ?', me.id),
      q('DELETE FROM sync_state WHERE user = ?', me.id),
      q('DELETE FROM users WHERE id = ? AND banned = 0', me.id),
      // The ID stays with a ban, or erasing would lift it
      q("UPDATE users SET name = '' WHERE id = ?", me.id),
    ]);
    await tally(ctx, played);
    await placeAgain(ctx, weeks);
    // The totals are right already. This is for the order in lists, as far as the limit allows.
    for (const b of touched.slice(0, 4)) {
      await recount(b);
    }
    return { ok: true };
  }

  async function recount(build) {
    const r = await q(
      `SELECT b.created, (SELECT COUNT(*) FROM votes WHERE build = b.id AND v = 1) AS up,
        (SELECT COUNT(*) FROM votes WHERE build = b.id AND v = -1) AS down,
        (SELECT COUNT(*) FROM votes WHERE build = b.id AND fun = 1) AS fun,
        (SELECT COUNT(*) FROM comments WHERE build = b.id AND deleted = 0 AND hidden = 0) AS comments
       FROM builds b WHERE b.id = ?`,
      build,
    ).first();
    if (!r) {
      return undefined;
    }
    await q(
      'UPDATE builds SET up = ?, down = ?, fun = ?, comments = ?, hot = ?, best = ? WHERE id = ?',
      r.up,
      r.down,
      r.fun,
      r.comments,
      hot(r.up, r.down, r.created),
      best(r.up, r.down),
      build,
    ).run();
    return { up: r.up, down: r.down, fun: r.fun, comments: r.comments };
  }

  if (root === 'builds' && !key && m === 'GET') {
    const p = url.searchParams;
    const where = [me?.admin ? '1 = 1' : 'b.hidden = 0'];
    const args = [];
    if (MODES.includes(p.get('mode'))) {
      where.push('b.mode = ?');
      args.push(p.get('mode'));
    }
    if (/^[012]$/.test(p.get('class') ?? '')) {
      where.push('b.class IN (?, 3)');
      args.push(Number(p.get('class')));
    }
    if (p.get('following')) {
      need();
      where.push('b.author IN (SELECT creator FROM follows WHERE user = ?)');
      args.push(me.id);
    }
    if (p.get('author')) {
      where.push('b.author = ?');
      args.push(p.get('author'));
    }
    for (const w of (p.get('q') ?? '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5)) {
      // Not LIKE: the database refuses patterns over 50 bytes, which is 16 letters of Japanese
      where.push('instr(b.search, ?) > 0');
      args.push(w.slice(0, 30));
    }
    if (p.get('beginner')) {
      where.push('b.id IN (SELECT build FROM beginner WHERE ok = 1)');
    }
    if (p.get('video')) {
      where.push(`b.body LIKE '%"video":"https%'`);
    }
    const sort = Object.hasOwn(SORTS, p.get('sort')) ? SORTS[p.get('sort')] : 'hot';
    const page = Math.min(Math.max(Number.parseInt(p.get('page') ?? '0', 10) || 0, 0), 200);
    const rows = await q(
      `SELECT b.*, u.name, ${WORN}, v.v AS my_v, v.fun AS my_fun,
         (b.author = ? OR EXISTS (SELECT 1 FROM creators WHERE id = b.author)) AS creator
       FROM builds b JOIN users u ON u.id = b.author
       LEFT JOIN votes v ON v.build = b.id AND v.user = ?
       ${sort === 'results' ? 'LEFT JOIN build_stats s ON s.build = b.id' : ''}
       WHERE ${where.join(' AND ')}
       ORDER BY ${sort === 'results' ? 'COALESCE(s.score, -1)' : `b.${sort}`} DESC, b.created DESC LIMIT ? OFFSET ?`,
      env.ADMIN_ID ?? '',
      me?.id ?? '',
      ...args,
      PAGE + 1,
      page * PAGE,
    ).all();
    return {
      builds: await withStats(
        ctx,
        await markBeginner(ctx, await mark(ctx, rows.results.slice(0, PAGE).map(card))),
      ),
      more: rows.results.length > PAGE,
    };
  }

  if (root === 'builds' && !key && m === 'POST') {
    need();
    const sent = await body();
    notTrapped(sent, fail);
    const b = parseBuild(sent, me.creator);
    checkBuildLinks(ctx, b);
    const newId = id();
    const from = sent.remixOf ? await checkRemix(ctx, sent.remixOf, b.json) : undefined;
    // The credit goes in first, so a remix is never up without it
    if (from) {
      await addRemix(ctx, newId, from).run();
    }
    try {
      await saveBuild(ctx, newId, b, hot(1, 0, now));
    } catch (e) {
      if (from) {
        await db.batch(forgetRemix(ctx, newId));
      }
      throw e;
    }
    await db.batch([
      q('INSERT INTO votes (build, user, v) VALUES (?, ?, 1)', newId, me.id),
      ...onPost(ctx, newId),
      ...(from ? onRemix(ctx, newId, from.author) : []),
    ]);
    await recount(newId);
    // After the answer, so posting never waits for it
    waitUntil(
      checkBadges(ctx, [...new Set([me.id, ...(from ? [from.author] : [])])]).catch((e) =>
        console.error(e?.message),
      ),
    );
    return { id: newId };
  }

  if (root === 'builds' && key) {
    const row = await q(
      `SELECT b.*, u.name, ${WORN}, v.v AS my_v, v.fun AS my_fun,
         (b.author = ? OR EXISTS (SELECT 1 FROM creators WHERE id = b.author)) AS creator
       FROM builds b JOIN users u ON u.id = b.author
       LEFT JOIN votes v ON v.build = b.id AND v.user = ? WHERE b.id = ?`,
      env.ADMIN_ID ?? '',
      me?.id ?? '',
      key,
    ).first();
    const mine = row && me && (row.author === me.id || me.admin);
    if (!row || (row.hidden && !mine)) {
      throw new Fail(404, "That build isn't here anymore.");
    }

    if (!sub && m === 'GET') {
      const [b] = await withStats(ctx, await markBeginner(ctx, await mark(ctx, [card(row)])));
      return withRemixes(ctx, b);
    }
    if (!sub && m === 'PUT') {
      need();
      if (row.author !== me.id) {
        throw new Fail(403, 'Only the author can edit a build.');
      }
      const sent = await body();
      const b = parseBuild(sent, me.creator);
      checkBuildLinks(ctx, b, sent.changes);
      await checkEdit(ctx, key, JSON.parse(b.json).loadout.equipped);
      await checkRemixEdit(ctx, key, b.json);
      await db.batch([
        ...keepVersion(ctx, row, b, sent),
        ...recheck(ctx, key, row.body, b.json),
        q(
          'UPDATE builds SET title = ?, mode = ?, class = ?, tags = ?, version = ?, body = ?, search = ?, updated = ? WHERE id = ?',
          b.title,
          b.mode,
          b.cls,
          JSON.stringify(b.tags),
          b.version,
          b.json,
          b.search,
          now,
          key,
        ),
      ]);
      return { id: key };
    }
    if (!sub && m === 'DELETE') {
      need();
      if (!mine) {
        throw new Fail(403, 'Only the author can delete a build.');
      }
      await settleDue(ctx);
      const weeks = await weeksOf(ctx, { build: key });
      await db.batch([
        ...forgetBuild(ctx, key),
        q('DELETE FROM challenge_entries WHERE build = ?', key),
        q('DELETE FROM featured WHERE build = ?', key),
        ...forgetResults(ctx, key),
        ...forgetTested(ctx, key),
        ...forgetVersions(ctx, key),
        ...forgetBeginner(ctx, key),
        ...forgetBeat(ctx, key),
        ...forgetIdeaBuild(ctx, key),
        ...forgetPreviews(ctx, key),
        ...forgetRemix(ctx, key),
        q(
          'DELETE FROM comment_votes WHERE comment IN (SELECT id FROM comments WHERE build = ?)',
          key,
        ),
        q('DELETE FROM reports WHERE target IN (SELECT id FROM comments WHERE build = ?)', key),
        q('DELETE FROM comments WHERE build = ?', key),
        q('DELETE FROM votes WHERE build = ?', key),
        q('DELETE FROM reports WHERE target = ?', key),
        q("DELETE FROM counts WHERE kind = 'build' AND key = ?", key),
        q('DELETE FROM builds WHERE id = ?', key),
      ]);
      await placeAgain(ctx, weeks);
      return { ok: true };
    }
    if (!sub && m === 'PATCH') {
      need();
      if (!me.admin) {
        throw new Fail(403, 'Only the site owner can do that.');
      }
      const { hidden } = await body();
      await db.batch([
        q('UPDATE builds SET hidden = ?, reports = 0 WHERE id = ?', hidden ? 1 : 0, key),
        ...(hidden ? [...forgetBuild(ctx, key), ...forgetPreviews(ctx, key)] : []),
        q('DELETE FROM reports WHERE target = ?', key),
      ]);
      // Someone else can move up, or this one comes back to its place
      await placeAgain(ctx, await weeksOf(ctx, { build: key }));
      return { ok: true };
    }
    if (sub === 'vote' && m === 'POST') {
      need();
      const { v, fun } = await body();
      const vote = v === undefined ? (row.my_v ?? 0) : v;
      if (![-1, 0, 1].includes(vote)) {
        throw new Fail(400, 'That vote was not readable.');
      }
      const isFun = fun === undefined ? (row.my_fun ?? 0) : fun ? 1 : 0;
      // A vote after the end must not count toward a challenge nobody has looked at yet
      await settleDue(ctx);
      await q(
        'INSERT INTO votes (build, user, v, fun) VALUES (?, ?, ?, ?) ON CONFLICT (build, user) DO UPDATE SET v = excluded.v, fun = excluded.fun',
        key,
        me.id,
        vote,
        isFun,
      ).run();
      const counts = await recount(key);
      const news = onVotes(ctx, key, row.author, row.up, counts?.up ?? 0);
      if (news.length) {
        await db.batch(news);
      }
      return { ...counts, myVote: vote, myFun: Boolean(isFun) };
    }
    if (sub === 'comments' && m === 'GET') {
      const rows = await q(
        `SELECT c.*, u.name, ${WORN}, v.v AS my_v FROM comments c LEFT JOIN users u ON u.id = c.author
         LEFT JOIN comment_votes v ON v.comment = c.id AND v.user = ?
         WHERE c.build = ? ORDER BY c.created LIMIT 500`,
        me?.id ?? '',
        key,
      ).all();
      return {
        comments: rows.results.map((c) => {
          const gone = c.deleted || (c.hidden && !me?.admin);
          return {
            id: c.id,
            parent: c.parent,
            text: gone ? '' : c.text,
            gone: Boolean(gone),
            hidden: Boolean(me?.admin && c.hidden),
            created: c.created,
            up: c.up,
            down: c.down,
            myVote: c.my_v ?? 0,
            author: gone ? null : { id: c.author, name: c.name, title: badgeName(c.worn) },
          };
        }),
      };
    }
    if (sub === 'comments' && m === 'POST') {
      need();
      const c = await body();
      notTrapped(c, fail);
      const t = text(c.text, 1500, 'The comment', true);
      checkLinks(ctx, 2, t);
      let repliedTo;
      if (c.parent) {
        const parent = await q(
          'SELECT parent, author FROM comments WHERE id = ? AND build = ? AND deleted = 0',
          String(c.parent),
          key,
        ).first();
        if (!parent) {
          throw new Fail(404, 'The comment you replied to is gone.');
        }
        repliedTo = parent.author;
        c.parent = parent.parent ?? String(c.parent); // one level of replies
      }
      const newId = id();
      await saveComment(ctx, { id: newId, build: key, parent: c.parent ?? null, text: t });
      await recount(key);
      const news = onComment(ctx, newId, key, row.author, repliedTo);
      if (news.length) {
        await db.batch(news);
      }
      return { id: newId };
    }
  }

  if (root === 'setups' && !key && m === 'GET') {
    const p = url.searchParams;
    const where = [me?.admin ? '1 = 1' : 's.hidden = 0'];
    const args = [];
    for (const [name, max] of [
      ['platform', 12],
      ['input', 20],
      ['aim', 6],
    ]) {
      if (p.get(name)) {
        where.push(`s.${name} = ?`);
        args.push(p.get(name).slice(0, max));
      }
    }
    if (p.get('mine')) {
      need();
      where.push('s.author = ?');
      args.push(me.id);
    }
    for (const w of (p.get('q') ?? '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5)) {
      where.push('instr(s.search, ?) > 0');
      args.push(w.slice(0, 30));
    }
    const sort =
      new Map([
        ['new', 'updated'],
        ['fps', 'fps'],
      ]).get(p.get('sort')) ?? 'helpful';
    const rows = await q(
      `SELECT s.*, u.name, s.author = ? AS mine,
         EXISTS (SELECT 1 FROM setup_votes WHERE setup = s.id AND user = ?) AS my_h
       FROM setups s JOIN users u ON u.id = s.author
       WHERE ${where.join(' AND ')} ORDER BY s.${sort} DESC, s.updated DESC LIMIT 60`,
      me?.id ?? '',
      me?.id ?? '',
      ...args,
    ).all();
    return { setups: rows.results.map(setupOut) };
  }

  // One setup per platform, so saving again updates it
  if (root === 'setups' && !key && m === 'PUT') {
    need();
    const sent = await body();
    const s = parseSetup(sent, text, (message, field) => new Fail(400, message, field));
    // Every box in it that takes words
    checkLinks(ctx, 2, ...Object.values(JSON.parse(s.json)));
    await q(
      `INSERT INTO setups (id, author, platform, input, aim, body, search, fps, created, updated)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)
       ON CONFLICT (author, platform) DO UPDATE SET input = excluded.input, aim = excluded.aim,
         body = excluded.body, search = excluded.search, fps = excluded.fps, updated = excluded.updated`,
      id(),
      me.id,
      s.platform,
      s.input,
      s.aim,
      s.json,
      s.search,
      s.fps,
      now,
    ).run();
    return { ok: true };
  }

  if (root === 'setups' && key) {
    need();
    const s = await q('SELECT * FROM setups WHERE id = ?', key).first();
    if (!s || (s.hidden && s.author !== me.id && !me.admin)) {
      throw new Fail(404, 'That setup is gone.');
    }
    if (!sub && m === 'DELETE') {
      if (s.author !== me.id && !me.admin) {
        throw new Fail(403, 'You can only delete your own setup.');
      }
      await db.batch([
        q('DELETE FROM setup_votes WHERE setup = ?', key),
        q('DELETE FROM reports WHERE target = ?', key),
        q('DELETE FROM setups WHERE id = ?', key),
      ]);
      return { ok: true };
    }
    if (!sub && m === 'PATCH' && me.admin) {
      const { hidden } = await body();
      await db.batch([
        q('UPDATE setups SET hidden = ?, reports = 0 WHERE id = ?', hidden ? 1 : 0, key),
        q('DELETE FROM reports WHERE target = ?', key),
      ]);
      return { ok: true };
    }
    if (sub === 'helpful' && m === 'POST') {
      if (s.author === me.id) {
        throw new Fail(400, "You can't vote for your own setup.");
      }
      const { on } = await body();
      await (
        on
          ? q('INSERT OR IGNORE INTO setup_votes (setup, user) VALUES (?, ?)', key, me.id)
          : q('DELETE FROM setup_votes WHERE setup = ? AND user = ?', key, me.id)
      ).run();
      const n = await q('SELECT COUNT(*) AS n FROM setup_votes WHERE setup = ?', key).first();
      await q('UPDATE setups SET helpful = ? WHERE id = ?', n.n, key).run();
      return { helpful: n.n, myHelpful: Boolean(on) };
    }
  }

  if (root === 'comments' && key) {
    need();
    const c = await q('SELECT * FROM comments WHERE id = ? AND deleted = 0', key).first();
    if (!c) {
      throw new Fail(404, 'That comment is gone.');
    }
    if (!sub && m === 'DELETE') {
      if (c.author !== me.id && !me.admin) {
        throw new Fail(403, 'You can only delete your own comments.');
      }
      await db.batch([
        q("UPDATE comments SET deleted = 1, text = '' WHERE id = ?", key),
        ...forgetComment(ctx, key),
        q('DELETE FROM reports WHERE target = ?', key),
      ]);
      await recount(c.build);
      return { ok: true };
    }
    if (!sub && m === 'PATCH' && me.admin) {
      const { hidden } = await body();
      await db.batch([
        q('UPDATE comments SET hidden = ?, reports = 0 WHERE id = ?', hidden ? 1 : 0, key),
        ...(hidden ? forgetComment(ctx, key) : []),
        q('DELETE FROM reports WHERE target = ?', key),
      ]);
      await recount(c.build);
      return { ok: true };
    }
    if (sub === 'vote' && m === 'POST') {
      const at = await q('SELECT hidden FROM builds WHERE id = ?', c.build).first();
      if ((c.hidden || !at || at.hidden) && !me.admin) {
        throw new Fail(404, 'That comment is gone.');
      }
      const { v } = await body();
      if (![-1, 0, 1].includes(v)) {
        throw new Fail(400, 'That vote was not readable.');
      }
      await q(
        'INSERT INTO comment_votes (comment, user, v) VALUES (?, ?, ?) ON CONFLICT (comment, user) DO UPDATE SET v = excluded.v',
        key,
        me.id,
        v,
      ).run();
      const r = await q(
        'SELECT COALESCE(SUM(v = 1), 0) AS up, COALESCE(SUM(v = -1), 0) AS down FROM comment_votes WHERE comment = ?',
        key,
      ).first();
      await q('UPDATE comments SET up = ?, down = ? WHERE id = ?', r.up, r.down, key).run();
      return { up: r.up, down: r.down, myVote: v };
    }
  }

  if (root === 'reports' && m === 'POST') {
    need();
    await checkReport(ctx);
    const r = await body();
    const table =
      new Map([
        ['comment', 'comments'],
        ['setup', 'setups'],
        ['idea', 'ideas'],
      ]).get(r.kind) ?? 'builds';
    const words = { builds: "title || ' ' || body", ideas: "title || ' ' || text", setups: 'body' }[
      table
    ];
    const target = await q(
      `SELECT id, ${words ?? 'text'} AS words FROM ${table} WHERE id = ?`,
      String(r.target),
    ).first();
    if (!target) {
      throw new Fail(404, 'That is already gone.');
    }
    await q(
      'INSERT OR IGNORE INTO reports (target, user, kind, reason, created) VALUES (?, ?, ?, ?, ?)',
      target.id,
      me.id,
      table,
      text(r.reason, 300, 'The reason', true),
      now,
    ).run();
    // Everyone's report reaches the owner. Only accounts older than a day can hide something with
    // them, so nobody can take a build down with a few accounts made for it.
    const n = await q(
      `SELECT COUNT(*) AS n, COUNT(*) FILTER (WHERE u.created < ?2 AND u.banned = 0) AS known
       FROM reports r LEFT JOIN users u ON u.id = r.user WHERE r.target = ?1`,
      target.id,
      now - NEW,
    ).first();
    // Calling someone a cheater comes down at the first report. The owner can put it back.
    const hide = n.known >= HIDE_AT || accuses(target.words);
    await q(
      `UPDATE ${table} SET reports = ?, hidden = CASE WHEN ? >= ${HIDE_AT} THEN 1 ELSE hidden END WHERE id = ?`,
      n.n,
      hide ? HIDE_AT : 0,
      target.id,
    ).run();
    const hideBuild = (c, build) => [...forgetBuild(c, build), ...forgetPreviews(c, build)];
    const forgetIt = { comments: forgetComment, builds: hideBuild, ideas: forgetIdea }[table];
    if (hide && forgetIt) {
      await db.batch(forgetIt(ctx, target.id));
      if (table === 'builds') {
        await placeAgain(ctx, await weeksOf(ctx, { build: target.id }));
      }
    }
    return { ok: true };
  }

  if (root === 'reports' && m === 'GET') {
    need();
    if (!me.admin) {
      throw new Fail(403, 'Only the site owner can see reports.');
    }
    const rows = await q(
      `SELECT r.target, r.kind, r.reason, r.created, b.title, COALESCE(c.text, i.title || char(10) || i.text) AS text,
         s.platform, s.body AS setup, COALESCE(c.build, b.id) AS build,
         COALESCE(b.hidden, c.hidden, s.hidden, i.hidden) AS hidden,
         u.id AS author, u.name, EXISTS (SELECT 1 FROM creators WHERE id = u.id) AS creator
       FROM reports r LEFT JOIN builds b ON b.id = r.target LEFT JOIN comments c ON c.id = r.target
       LEFT JOIN setups s ON s.id = r.target LEFT JOIN ideas i ON i.id = r.target
       LEFT JOIN users u ON u.id = COALESCE(b.author, c.author, s.author, i.author)
       ORDER BY r.created DESC LIMIT 100`,
    ).all();
    return { reports: rows.results };
  }

  if (root === 'ban' && key && m === 'POST') {
    need();
    if (!me.admin || key === me.id) {
      throw new Fail(403, 'Only the site owner can do that.');
    }
    if ((await body()).on === false) {
      // What they posted stays hidden until it is shown again one by one
      await q('UPDATE users SET banned = 0 WHERE id = ?', key).run();
      return { ok: true };
    }
    await settleDue(ctx);
    const played = await buildsOf(ctx, key);
    await db.batch([
      q('UPDATE users SET banned = 1 WHERE id = ?', key),
      ...forgetMatches(ctx, key),
      ...forgetOverlay(ctx, key),
      ...forgetBeatPerson(ctx, key),
      ...banIdeas(ctx, key),
      ...forgetPerson(ctx, key),
      ...forgetPreviewsPerson(ctx, key),
      q('UPDATE builds SET hidden = 1 WHERE author = ?', key),
      q('UPDATE comments SET hidden = 1 WHERE author = ?', key),
      q('UPDATE setups SET hidden = 1 WHERE author = ?', key),
      q('DELETE FROM sessions WHERE user = ?', key),
    ]);
    await tally(ctx, played);
    await banEntries(ctx, key);
    return { ok: true };
  }

  throw new Fail(404, 'Nothing here.');
}

/** Adds a visit to one of the server's own pages to the totals, after the page has gone out. */
async function countPage(req, env, page) {
  if (page.status !== 200 || !page.headers.get('Content-Type')?.startsWith('text/html')) {
    return page;
  }
  const { sent, build, redirect } = visitPage(req, new URL(req.url), env.SITE_URL ?? '');
  const ip = req.headers.get('CF-Connecting-IP') ?? '';
  const now = Date.now();
  const thisPage = `page ${ip} ${new URL(req.url).pathname}`;
  // Once a minute, so a refresh or the redirect below isn't a second visit
  if ((sent || build) && !tooMany(`open ${ip}`, now, 40) && !tooMany(thisPage, now, 1)) {
    const ctx = { q: (sql, ...args) => env.DB.prepare(sql).bind(...args), now };
    waitUntil(
      env.DB.batch([
        ...(sent ? countOpen(ctx, sent) : []),
        ...(build ? [countBuild(ctx, build)] : []),
      ]).catch((e) => console.error(e?.message)),
    );
  }
  // The same page without the tags
  return redirect
    ? new Response(null, {
        status: 302,
        headers: { Location: redirect, 'Cache-Control': 'no-store', ...SAFE },
      })
    : page;
}

async function answer(req, env) {
  const origin = req.headers.get('Origin');
  const allowed = (env.SITE_ORIGIN ?? '').split(',');
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    ...SAFE,
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
    Vary: 'Origin',
    ...(origin && allowed.includes(origin)
      ? {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE',
          'Access-Control-Max-Age': '86400',
        }
      : {}),
  };
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }
  try {
    const { pathname } = new URL(req.url);
    if (isSignIn(pathname)) {
      const { status, body } = await signIn(req, env, pathname, allowed);
      return new Response(JSON.stringify(body), { status, headers });
    }
    const page = await publicPage(req, env);
    if (page) {
      return await countPage(req, env, page);
    }
    const result = await handle(req, env);
    if (changesPages(req.method, pathname)) {
      await publicChanged(env).catch((e) => console.error(e?.message));
    }
    return new Response(JSON.stringify(result), { headers });
  } catch (e) {
    const status = e instanceof Fail ? e.status : 500;
    if (status === 500) {
      console.error(e?.message);
    }
    return new Response(
      JSON.stringify({
        error: status === 500 ? 'Something broke on our side. Try again.' : e.message,
        ...(status !== 500 && e.field && { field: e.field }),
      }),
      { status, headers },
    );
  }
}

export default {
  /** Every 10 minutes. See deploy.mjs. */
  async scheduled(_, env, run) {
    const q = (sql, ...args) => env.DB.prepare(sql).bind(...args);
    const ctx = { db: env.DB, q, env, now: Date.now(), id };
    run.waitUntil(tick(ctx));
    run.waitUntil(checkSome(ctx).catch((e) => console.error(e?.message)));
  },
  async fetch(req, env) {
    return (
      refuseHttp(req, publicVisit(req, new URL(req.url))) ??
      stayOnHttps(req, await answer(req, env))
    );
  },
};
