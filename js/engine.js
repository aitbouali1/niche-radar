/* Niche Radar — engine.
   YouTube Data API v3 calls, quota accounting, cache, and the scoring that turns
   raw numbers into "big views on a small channel" rows.

   Classic script, no modules, no build step: the same file runs from a file://
   page (desktop launcher) and from GitHub Pages. */
(function () {
  'use strict';
  const NR = (window.NR = window.NR || {});

  NR.COST = { SEARCH: 100, VIDEOS: 1, CHANNELS: 1 };
  NR.LS_KEY = 'nicheRadar.v1';

  NR.ApiError = class ApiError extends Error {
    constructor(code, message, detail) {
      super(message);
      this.name = 'ApiError';
      this.code = code || 'ERR';
      this.detail = detail || '';
    }
  };

  NR.DEFAULTS = {
    settings: { apiKey: '', region: 'any', lang: 'en', windowDays: 7, perSeed: 50, demo: false,
      dailyQuota: 10000, cacheHours: 6, warnUnits: 1200 },
    hot: { minViews: 1000000, maxSubs: 50000, minRatio: 20, maxAge: 90 },
    filters: { text: '', minViews: 0, maxSubs: 0, minRatio: 0, maxAge: 0, seed: '', onlyHot: false,
      shortsOnly: true, sort: 'viewsPerDay', view: 'videos', chanMinViews: 1000000 },
    seeds: 'ranking\nsatisfying\nfacts\ngorilla tag',
    saved: [],
    quota: { day: '', used: 0 },
    cache: {},
    shorts: {}
  };

  NR.load = function () {
    const d = JSON.parse(JSON.stringify(NR.DEFAULTS));
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(NR.LS_KEY) || 'null'); } catch (e) { raw = null; }
    if (raw && typeof raw === 'object') {
      ['settings', 'hot', 'filters', 'quota', 'cache', 'shorts'].forEach(function (k) {
        if (raw[k] && typeof raw[k] === 'object') Object.assign(d[k], raw[k]);
      });
      if (typeof raw.seeds === 'string') d.seeds = raw.seeds;
      if (Array.isArray(raw.saved)) d.saved = raw.saved;
    }
    return d;
  };

  NR.state = NR.load();

  /* A key shipped in config.js is used on first launch so the app works with
     nothing to paste. A key typed in Settings always wins over the file. */
  NR.configKey = function () {
    const c = window.NR_CONFIG || {};
    return String(c.apiKey || '').trim();
  };

  NR.persist = function () {
    try { localStorage.setItem(NR.LS_KEY, JSON.stringify(NR.state)); }
    catch (e) { /* storage full or blocked: keep working in memory */ }
  };

  /* ---------- quota ---------- */

  NR.dayKey = function () {
    try { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  };

  NR.quota = function () {
    const q = NR.state.quota;
    if (q.day !== NR.dayKey()) { q.day = NR.dayKey(); q.used = 0; }
    return q;
  };

  NR.cap = function () { return Math.max(100, Number(NR.state.settings.dailyQuota) || 10000); };
  NR.remaining = function () { return Math.max(0, NR.cap() - NR.quota().used); };

  NR.spend = function (units) {
    const q = NR.quota();
    const cap = NR.cap();
    if (q.used + units > cap) {
      throw new NR.ApiError('LOCAL_QUOTA',
        'Stopped before spending: this step needs ' + units + ' units and only ' + Math.max(0, cap - q.used) +
        ' of today\'s ' + cap + ' are left. Google resets the quota at midnight US Pacific, or raise the daily limit in Settings.');
    }
    q.used += units;
    NR.persist();
  };

  /* ---------- errors ---------- */

  NR.mapError = function (data, status) {
    const err = (data && data.error) || {};
    const first = (err.errors && err.errors[0]) || {};
    const reason = first.reason || err.status || ('HTTP_' + status);
    const said = err.message ? ' Google said: "' + err.message + '"' : '';
    const table = {
      API_KEY_INVALID: 'The key was rejected as invalid. Copy it again from Google Cloud > APIs & Services > Credentials.',
      badRequest: 'Google rejected the request. That is almost always a mistyped or truncated key: paste it again in Settings.',
      SERVICE_DISABLED: 'YouTube Data API v3 is not enabled on the project this key belongs to. Google Cloud > APIs & Services > Library > YouTube Data API v3 > Enable.',
      accessNotConfigured: 'YouTube Data API v3 is not enabled on the project this key belongs to. Enable it in Google Cloud > APIs & Services > Library.',
      quotaExceeded: 'The daily quota for this key is used up. It resets at midnight US Pacific.',
      dailyLimitExceeded: 'The daily quota for this key is used up. It resets at midnight US Pacific.',
      rateLimitExceeded: 'Too many requests in a short time. Wait a minute, then run again.',
      ipRefererBlocked: 'This key has an application restriction that blocks this page. In Google Cloud set Application restrictions to None for the desktop app, or HTTP referrers with your github.io address for the web version.',
      refererBlocked: 'This key is restricted to other web addresses. Add your github.io address to the key\'s HTTP referrer list, or set restrictions to None.',
      forbidden: 'Google refused the key (403). Check its application restrictions and that YouTube Data API v3 is enabled.',
      keyExpired: 'This key has expired. Create a new one in Google Cloud > Credentials.'
    };
    return new NR.ApiError(reason, (table[reason] || ('The request failed (' + reason + ').')) + said);
  };

  /* ---------- raw API ---------- */

  NR.api = async function (endpoint, params) {
    if (NR.state.settings.demo) {
      await new Promise(function (r) { setTimeout(r, 120 + Math.random() * 260); });
      return NR.demo[endpoint](params);
    }
    const key = String(NR.state.settings.apiKey || '').trim();
    if (!key) throw new NR.ApiError('NO_KEY', 'No API key yet. Open Settings and paste your YouTube Data API key.');
    const url = new URL('https://www.googleapis.com/youtube/v3/' + endpoint);
    Object.keys(params).forEach(function (k) {
      const v = params[k];
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
    });
    url.searchParams.set('key', key);
    let res;
    try { res = await fetch(url.toString()); }
    catch (e) { throw new NR.ApiError('NETWORK', 'Could not reach Google. Check the connection, or a firewall or ad-blocker blocking googleapis.com.'); }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) throw NR.mapError(data, res.status);
    return data || {};
  };

  NR.testKey = async function () {
    if (NR.state.settings.demo) return 'Demo mode is on, so no key was checked. Turn demo off in Settings to test the real key.';
    NR.spend(NR.COST.VIDEOS);
    const d = await NR.api('videos', { part: 'snippet', id: 'dQw4w9WgXcQ' });
    const item = d.items && d.items[0];
    if (!item) throw new NR.ApiError('EMPTY', 'The key answered but returned nothing for a known video. Unusual; try a real search.');
    return 'Key works. Test call came back with "' + item.snippet.title + '" from ' + item.snippet.channelTitle + '. 1 unit spent.';
  };

  /* ---------- cache ---------- */

  NR.cacheKey = function (seed) {
    const s = NR.state.settings;
    const hours = Math.max(1, Number(s.cacheHours) || 6);
    const bucket = Math.floor(Date.now() / (hours * 3600000));
    return [s.demo ? 'demo' : 'live', String(seed).toLowerCase().trim(), s.region, s.lang, s.windowDays, s.perSeed, bucket].join('|');
  };

  NR.cacheGet = function (k) {
    const c = NR.state.cache[k];
    return c && Array.isArray(c.rows) ? c.rows : null;
  };

  NR.cachePut = function (k, rows) {
    const c = NR.state.cache;
    c[k] = { at: Date.now(), rows: rows };
    const keys = Object.keys(c);
    if (keys.length > 60) {
      keys.sort(function (a, b) { return c[a].at - c[b].at; });
      keys.slice(0, keys.length - 60).forEach(function (x) { delete c[x]; });
    }
    NR.persist();
  };

  /* ---------- calls ---------- */

  function isoDaysAgo(days) { return new Date(Date.now() - days * 86400000).toISOString(); }
  function chunk(a, n) { const out = []; for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n)); return out; }

  NR.searchIds = async function (seed) {
    const s = NR.state.settings;
    const params = {
      part: 'snippet', type: 'video', videoDuration: 'short', order: 'viewCount',
      maxResults: String(Math.min(50, Number(s.perSeed) || 50)),
      q: seed, publishedAfter: isoDaysAgo(Number(s.windowDays) || 7)
    };
    if (s.region && s.region !== 'any') params.regionCode = s.region;
    if (s.lang && s.lang !== 'any') params.relevanceLanguage = s.lang;
    NR.spend(NR.COST.SEARCH);
    const d = await NR.api('search', params);
    return (d.items || []).map(function (it) { return it.id && (it.id.videoId || it.id); }).filter(Boolean);
  };

  NR.fetchVideos = async function (ids) {
    const out = [];
    for (const part of chunk(ids, 50)) {
      NR.spend(NR.COST.VIDEOS);
      const d = await NR.api('videos', { part: 'snippet,statistics,contentDetails', id: part.join(',') });
      out.push.apply(out, d.items || []);
    }
    return out;
  };

  NR.fetchChannels = async function (ids) {
    const out = [];
    for (const part of chunk(ids, 50)) {
      NR.spend(NR.COST.CHANNELS);
      const d = await NR.api('channels', { part: 'snippet,statistics', id: part.join(',') });
      out.push.apply(out, d.items || []);
    }
    return out;
  };

  NR.thumbUrl = function (sn) {
    const t = (sn && sn.thumbnails) || {};
    const pick = t.medium || t.high || t.standard || t.maxres || t.default;
    return (pick && pick.url) ? pick.url : '';
  };

  NR.durationSec = function (iso) {
    const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '');
    if (!m) return null;
    return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
  };

  /* ---------- Shorts verification ----------
     YouTube's API has no "Shorts only" filter, and oEmbed is no help: it returns
     thumbnail_width/height 480x360 for vertical Shorts AND for ordinary 16:9
     videos (checked on 28 Shorts and 18 long videos). What does separate them is
     the video's own original-aspect thumbnail, i.ytimg.com/vi/<id>/oardefault.jpg:
     portrait for every Short tested, HTTP 404 for every 16:9 video. Reading an
     image's naturalWidth/naturalHeight needs no CORS, no key and no API quota. */

  NR.SHORTS_LIMIT = 180;

  function hashStr(str) {
    let x = 2166136261;
    for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); }
    return x >>> 0;
  }

  NR.probeShorts = function (id, timeoutMs) {
    return new Promise(function (resolve) {
      const img = new Image();
      let done = false;
      const finish = function (rec) {
        if (done) return;
        done = true;
        img.onload = img.onerror = null;
        resolve(rec);
      };
      const timer = setTimeout(function () { finish({ v: 'error', w: 0, h: 0 }); }, timeoutMs || 9000);
      img.onload = function () {
        clearTimeout(timer);
        finish({
          v: img.naturalHeight > img.naturalWidth ? 'vertical' : 'horizontal',
          w: img.naturalWidth, h: img.naturalHeight
        });
      };
      img.onerror = function () { clearTimeout(timer); finish({ v: 'no-oar', w: 0, h: 0 }); };
      img.referrerPolicy = 'no-referrer';
      img.src = 'https://i.ytimg.com/vi/' + id + '/oardefault.jpg';
    });
  };

  function demoVerdict(id) {
    const n = hashStr(id) % 100;
    if (n < 70) return { v: 'vertical', w: 1080, h: 1920 };
    if (n < 88) return { v: 'horizontal', w: 1920, h: 1080 };
    if (n < 95) return { v: 'no-oar', w: 0, h: 0 };
    return { v: 'error', w: 0, h: 0 };
  }

  NR.verifyShorts = async function (rows, onProgress) {
    const cache = NR.state.shorts || (NR.state.shorts = {});
    const demo = !!NR.state.settings.demo;
    const todo = rows.filter(function (r) {
      if (r.durationSec !== null && r.durationSec > NR.SHORTS_LIMIT) return false;
      return !cache[(demo ? 'demo:' : '') + r.id];
    });
    let next = 0, done = 0;
    const worker = async function () {
      while (next < todo.length) {
        const r = todo[next++];
        const rec = demo ? demoVerdict(r.id) : await NR.probeShorts(r.id);
        cache[(demo ? 'demo:' : '') + r.id] = { v: rec.v, w: rec.w, h: rec.h, at: Date.now() };
        done++;
        if (onProgress) onProgress(done, todo.length);
      }
    };
    const lanes = [];
    for (let i = 0; i < Math.min(6, todo.length); i++) lanes.push(worker());
    await Promise.all(lanes);
    const keys = Object.keys(cache);
    if (keys.length > 4000) {
      keys.sort(function (a, b) { return (cache[a].at || 0) - (cache[b].at || 0); });
      keys.slice(0, keys.length - 4000).forEach(function (k) { delete cache[k]; });
    }
    NR.persist();
    return rows;
  };

  NR.applyShortsVerdict = function (rows) {
    const cache = NR.state.shorts || {};
    const demo = !!NR.state.settings.demo;
    rows.forEach(function (r) {
      const c = cache[(demo ? 'demo:' : '') + r.id];
      r.shortsVerdict = c ? c.v : 'pending';
      r.shortsAspect = (c && c.w) ? (c.w + '\u00d7' + c.h) : '';
    });
    return rows;
  };

  /* why a row is kept or dropped: 'vertical' | 'horizontal' | 'too-long' | 'unverified' */
  NR.shortsReason = function (r) {
    if (r.durationSec !== null && r.durationSec !== undefined && r.durationSec > NR.SHORTS_LIMIT) return 'too-long';
    if (r.shortsVerdict === 'vertical') return 'vertical';
    if (r.shortsVerdict === 'horizontal' || r.shortsVerdict === 'no-oar') return 'horizontal';
    return 'unverified';
  };

  /* ---------- scoring ---------- */

  NR.buildRows = function (videos, channels, seed) {
    const chmap = new Map();
    channels.forEach(function (c) { chmap.set(c.id, c); });
    const now = Date.now();
    return videos.map(function (v) {
      const st = v.statistics || {};
      const sn = v.snippet || {};
      const ch = chmap.get(sn.channelId) || null;
      const cst = (ch && ch.statistics) || {};
      const views = Number(st.viewCount || 0);
      const subs = (cst.hiddenSubscriberCount || cst.subscriberCount === undefined) ? null : Number(cst.subscriberCount);
      const pub = sn.publishedAt;
      const videoAgeDays = pub ? Math.max(0.02, (now - Date.parse(pub)) / 86400000) : null;
      const chPub = ch && ch.snippet && ch.snippet.publishedAt;
      const channelAgeDays = chPub ? Math.max(0, (now - Date.parse(chPub)) / 86400000) : null;
      return {
        id: v.id,
        title: sn.title || '(no title)',
        channelId: sn.channelId || '',
        channel: sn.channelTitle || (ch && ch.snippet && ch.snippet.title) || '(unknown channel)',
        publishedAt: pub || null,
        durationSec: NR.durationSec((v.contentDetails || {}).duration),
        thumbnail: NR.thumbUrl(sn),
        description: sn.description || '',
        hasShortsTag: /#shorts?\b/i.test((sn.title || '') + ' ' + (sn.description || '')),
        shortsVerdict: 'pending',
        shortsAspect: '',
        views: views,
        likes: Number(st.likeCount || 0),
        comments: Number(st.commentCount || 0),
        subs: subs,
        subsHidden: !!cst.hiddenSubscriberCount,
        channelPublishedAt: chPub || null,
        channelAgeDays: channelAgeDays,
        videoAgeDays: videoAgeDays,
        viewsPerDay: videoAgeDays ? views / videoAgeDays : views,
        ratio: subs ? views / subs : null,
        channelVideos: cst.videoCount !== undefined ? Number(cst.videoCount) : null,
        channelViews: cst.viewCount !== undefined ? Number(cst.viewCount) : null,
        seeds: [seed],
        url: 'https://www.youtube.com/shorts/' + v.id
      };
    });
  };

  NR.isHot = function (r) {
    const h = NR.state.hot;
    const minViews = Number(h.minViews) || 0;
    const maxSubs = Number(h.maxSubs) || Infinity;
    const minRatio = Number(h.minRatio) || 0;
    const maxAge = Number(h.maxAge) || Infinity;
    const bigOnSmall = r.views >= minViews && r.subs !== null && r.subs <= maxSubs;
    const ratioHit = r.ratio !== null && r.ratio >= minRatio;
    const newChannel = r.channelAgeDays !== null && r.channelAgeDays <= maxAge;
    return bigOnSmall || ratioHit || newChannel;
  };

  /* ---------- run ---------- */

  NR.run = async function (seeds, onProgress) {
    const merged = new Map();
    const errors = [];
    let cached = 0;
    const add = function (rows) {
      rows.forEach(function (r) {
        const have = merged.get(r.id);
        if (have) {
          r.seeds.forEach(function (s) { if (have.seeds.indexOf(s) === -1) have.seeds.push(s); });
        } else {
          merged.set(r.id, r);
        }
      });
    };

    for (let i = 0; i < seeds.length; i++) {
      const seed = seeds[i];
      const ck = NR.cacheKey(seed);
      const hit = NR.cacheGet(ck);
      if (hit) {
        add(hit);
        cached++;
        onProgress({ phase: 'cache', seed: seed, index: i, total: seeds.length });
        continue;
      }
      try {
        onProgress({ phase: 'search', seed: seed, index: i, total: seeds.length });
        const ids = await NR.searchIds(seed);
        let rows = [];
        if (ids.length) {
          onProgress({ phase: 'videos', seed: seed, index: i, total: seeds.length, found: ids.length });
          const vids = await NR.fetchVideos(ids);
          const chans = await NR.fetchChannels(Array.from(new Set(vids.map(function (v) { return v.snippet.channelId; }))));
          rows = NR.buildRows(vids, chans, seed);
        }
        NR.cachePut(ck, rows);
        add(rows);
      } catch (e) {
        errors.push({ seed: seed, code: e.code || 'ERR', message: e.message || String(e) });
        if (['LOCAL_QUOTA', 'quotaExceeded', 'dailyLimitExceeded', 'SERVICE_DISABLED', 'accessNotConfigured',
          'API_KEY_INVALID', 'badRequest', 'NO_KEY', 'NETWORK'].indexOf(e.code) !== -1) break;
      }
    }
    return { rows: Array.from(merged.values()), errors: errors, cached: cached };
  };

  NR.estimateUnits = function (seeds) {
    let units = 0;
    seeds.forEach(function (s) { if (!NR.cacheGet(NR.cacheKey(s))) units += NR.COST.SEARCH + NR.COST.VIDEOS + NR.COST.CHANNELS; });
    return units;
  };

  /* a key shipped in config.js is used on first launch; a key typed in Settings wins */
  (function applyConfigKey() {
    if (!NR.state.settings.apiKey) {
      const k = NR.configKey();
      if (k) { NR.state.settings.apiKey = k; NR.persist(); }
    }
  })();

  NR.parseSeeds = function (text) {
    const seen = new Set();
    return String(text || '').split(/[\n,;]+/).map(function (s) { return s.trim(); })
      .filter(function (s) {
        if (!s) return false;
        const k = s.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
  };
})();
