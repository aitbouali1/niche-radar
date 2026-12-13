/* Niche Radar — demo data.
   Answers the same three calls the real YouTube API answers, with fake rows,
   so the whole app (scoring, filters, table, CSV, quota) can be exercised with
   no key and no network. Clearly flagged as demo in the UI. */
(function () {
  'use strict';
  const NR = (window.NR = window.NR || {});

  const vids = new Map();   // videoId -> API-shaped video item
  const chans = new Map();  // channelId -> API-shaped channel item
  const bySeed = new Map(); // seed -> [videoId]

  function hash(str) {
    let x = 2166136261;
    for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); }
    return x >>> 0;
  }
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  const HEAD = ['Ranking', 'Top 5', 'I tried', 'Nobody talks about', 'This is why', 'Wait for it', 'The truth about',
    'He did not expect', 'Stop doing', '3 things about', 'How to', 'POV:', 'Every', 'Last one', 'Do not try'];
  const MID = ['the hardest', 'the cheapest', 'the fastest', 'the weirdest', 'the easiest', 'the best', 'the most illegal',
    'the loudest', 'the slowest', 'the dumbest'];
  const TAIL = ['moments', 'tricks', 'fails', 'wins', 'edits', 'goals', 'builds', 'secrets', 'moves', 'clips'];
  const SUFF = ['Clips', 'Daily', 'Shorts', 'Hub', 'TV', 'Lab', 'Vibes', 'Zone', 'World', 'Edits', 'Army', 'Nation'];

  function xesc(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* Fake 320x180 thumbnail, drawn in the page, so demo mode shows the column
     without pretending to be a real YouTube image. */
  function fakeThumb(seedWord, i, r) {
    const hue = Math.floor(r() * 360);
    const label = cap(String(seedWord)).slice(0, 14);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="hsl(' + hue + ',52%,34%)"/>' +
      '<stop offset="1" stop-color="hsl(' + ((hue + 70) % 360) + ',58%,15%)"/></linearGradient></defs>' +
      '<rect width="320" height="180" fill="url(#g)"/>' +
      '<circle cx="268" cy="42" r="46" fill="rgba(255,255,255,.06)"/>' +
      '<text x="14" y="104" font-family="Segoe UI,Arial" font-size="25" font-weight="700" fill="rgba(255,255,255,.93)">' +
      xesc(label) + '</text>' +
      '<text x="14" y="136" font-family="Segoe UI,Arial" font-size="15" fill="rgba(255,255,255,.5)">DEMO ' + (i + 1) + '</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function makeSeed(seedWord, days) {
    const r = rng(hash(seedWord.toLowerCase()));
    const now = Date.now();
    const ids = [];

    /* a niche is a handful of channels pumping out Shorts, so build a pool first:
       that is what the Channels view groups on. */
    const poolSize = 4 + Math.floor(r() * 4);
    const pool = [];
    for (let c = 0; c < poolSize; c++) {
      const cid = 'UCdemo' + hash(seedWord + '#ch' + c).toString(36);
      const newChannel = r() < 0.4;
      const ageDays = newChannel ? Math.floor(5 + r() * 85) : Math.floor(90 + r() * 3000);
      const subs = Math.max(180, Math.floor(300 + r() * r() * 420000));
      const hidden = r() < 0.08;
      const entry = {
        cid: cid,
        title: cap(seedWord) + ' ' + pick(r, SUFF),
        ageDays: ageDays,
        subs: subs,
        hidden: hidden,
        views: 0,
        count: 0
      };
      pool.push(entry);
      chans.set(cid, {
        id: cid,
        snippet: { title: entry.title, publishedAt: new Date(now - ageDays * 86400000).toISOString() },
        statistics: hidden
          ? { hiddenSubscriberCount: true, videoCount: '0', viewCount: '0' }
          : { subscriberCount: String(subs), videoCount: '0', viewCount: '0' }
      });
    }

    for (let i = 0; i < 50; i++) {
      const roll = r();
      let views;
      if (roll < 0.18) views = 1000000 + Math.floor(r() * 24000000);
      else if (roll < 0.55) views = 120000 + Math.floor(r() * 880000);
      else views = 8000 + Math.floor(r() * 112000);

      const ch = pool[Math.floor(r() * pool.length) % pool.length];
      const videoAgeDays = 0.2 + r() * days;
      const dur = 12 + Math.floor(r() * 232);
      const vid = 'demo' + hash(seedWord + '|' + i).toString(36) + i;
      const thumb = fakeThumb(seedWord, i, r);

      vids.set(vid, {
        id: vid,
        snippet: {
          title: pick(r, HEAD) + ' ' + seedWord + ' ' + pick(r, MID) + ' ' + pick(r, TAIL) + (r() < 0.25 ? ' #shorts' : ''),
          channelId: ch.cid,
          channelTitle: ch.title,
          publishedAt: new Date(now - videoAgeDays * 86400000).toISOString(),
          description: r() < 0.15 ? 'Full clip #shorts' : '',
          thumbnails: { medium: { url: thumb, width: 320, height: 180 }, default: { url: thumb, width: 120, height: 90 } }
        },
        statistics: {
          viewCount: String(views),
          likeCount: String(Math.floor(views * (0.02 + r() * 0.08))),
          commentCount: String(Math.floor(views * (0.001 + r() * 0.006)))
        },
        contentDetails: { duration: 'PT' + dur + 'S' }
      });

      ch.views += views;
      ch.count += 1;
      ids.push(vid);
    }

    pool.forEach(function (ch) {
      const st = chans.get(ch.cid).statistics;
      st.viewCount = String(ch.views * 2 + Math.floor(r() * ch.views));
      st.videoCount = String(ch.count * (3 + Math.floor(r() * 12)));
    });

    bySeed.set(seedWord.toLowerCase(), ids);
    return ids;
  }

  function daysFromParam(iso) {
    if (!iso) return 7;
    const d = (Date.now() - Date.parse(iso)) / 86400000;
    return Math.max(1, Math.min(60, isFinite(d) ? d : 7));
  }

  NR.demo = {
    search(params) {
      const seed = String(params.q || '').trim() || 'demo';
      const days = daysFromParam(params.publishedAfter);
      const ids = makeSeed(seed, days);
      const max = Math.min(Number(params.maxResults) || 50, ids.length);
      return { items: ids.slice(0, max).map((id) => ({ id: { videoId: id } })) };
    },
    videos(params) {
      const ids = String(params.id || '').split(',').filter(Boolean);
      return { items: ids.map((id) => vids.get(id)).filter(Boolean) };
    },
    channels(params) {
      const ids = String(params.id || '').split(',').filter(Boolean);
      return { items: ids.map((id) => chans.get(id)).filter(Boolean) };
    }
  };
})();
