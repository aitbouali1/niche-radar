/* Niche Radar — UI. Classic script, no dependencies. */
(function () {
  'use strict';
  const NR = window.NR;
  const S = NR.state;
  const $ = function (id) { return document.getElementById(id); };

  const REGIONS = [['any', 'Worldwide'], ['MA', 'Morocco'], ['US', 'United States'], ['GB', 'United Kingdom'],
    ['FR', 'France'], ['DE', 'Germany'], ['ES', 'Spain'], ['IT', 'Italy'], ['TR', 'Turkey'], ['EG', 'Egypt'],
    ['SA', 'Saudi Arabia'], ['AE', 'UAE'], ['DZ', 'Algeria'], ['TN', 'Tunisia'], ['IN', 'India'], ['ID', 'Indonesia'],
    ['BR', 'Brazil'], ['MX', 'Mexico'], ['RU', 'Russia'], ['JP', 'Japan'], ['KR', 'South Korea'], ['PH', 'Philippines'],
    ['PK', 'Pakistan'], ['NG', 'Nigeria'], ['CA', 'Canada'], ['AU', 'Australia']];
  const LANGS = [['any', 'Any'], ['en', 'English'], ['ar', 'Arabic'], ['fr', 'French'], ['es', 'Spanish'],
    ['pt', 'Portuguese'], ['de', 'German'], ['tr', 'Turkish'], ['hi', 'Hindi'], ['id', 'Indonesian'],
    ['ru', 'Russian'], ['ur', 'Urdu'], ['it', 'Italian'], ['ja', 'Japanese'], ['ko', 'Korean']];
  const PRESETS = ['ranking', 'top 5', 'satisfying', 'facts', 'gorilla tag', 'vr', 'minecraft', 'roblox',
    'football edits', 'gym', 'cats', 'street food', 'life hacks', 'ai tools', 'coding', 'study', 'ww2',
    'history', 'movie recap', 'prank', 'cars', 'motivation', 'asmr', 'diy', 'money', 'anime', 'cooking', 'dogs'];

  let allRows = [];
  const sort = { key: 'viewsPerDay', dir: -1 };      // videos view
  const sortCh = { key: 'subs', dir: 1 };             // channels view: lowest subscribers first
  let openChannels = new Set();

  /* ---------- formatting ---------- */
  function fmtNum(n) {
    if (n === null || n === undefined || !isFinite(n)) return '\u2014';
    const a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
    if (a >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (a >= 1e3) return (a < 1e4 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') : Math.round(n / 1e3)) + 'K';
    return String(Math.round(n));
  }
  function fmtAge(days) {
    if (days === null || days === undefined || !isFinite(days)) return '\u2014';
    if (days < 1) return 'today';
    if (days < 30) return Math.round(days) + 'd';
    if (days < 365) return Math.round(days / 30) + 'mo';
    return (days / 365).toFixed(1).replace(/\.0$/, '') + 'y';
  }
  function fmtDate(iso) {
    if (!iso) return '\u2014';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '\u2014';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  }
  function fmtLen(sec) {
    if (sec === null || sec === undefined) return '\u2014';
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- chrome ---------- */
  function renderQuota() {
    const used = NR.quota().used, cap = NR.cap(), left = Math.max(0, cap - used);
    $('quotaText').textContent = 'Quota' + (S.settings.demo ? ' (demo)' : '') + ' ' + used.toLocaleString('en-US') + ' / ' + cap.toLocaleString('en-US') + ' \u00b7 ' + left.toLocaleString('en-US') + ' left';
    const pill = $('quotaPill');
    const pct = Math.min(100, (used / cap) * 100);
    $('quotaBar').style.width = pct + '%';
    pill.className = 'quota' + (pct >= 90 ? ' crit' : pct >= 70 ? ' low' : '');
  }
  function renderBanners() {
    $('demoBanner').classList.toggle('hidden', !S.settings.demo);
    const needsKey = !S.settings.demo && !String(S.settings.apiKey || '').trim();
    $('keyBanner').classList.toggle('hidden', !needsKey);
  }
  function status(msg) { $('status').textContent = msg || ''; }

  /* ---------- filters + table ---------- */
  function passes(r) {
    const f = S.filters;
    if (f.shortsOnly) {
      const why = NR.shortsReason(r);
      if (why === 'horizontal' || why === 'too-long') return false;
    }
    if (Number(f.minViews) && r.views < Number(f.minViews)) return false;
    if (Number(f.maxSubs) && (r.subs === null || r.subs > Number(f.maxSubs))) return false;
    if (Number(f.minRatio) && (r.ratio === null || r.ratio < Number(f.minRatio))) return false;
    if (Number(f.maxAge) && (r.channelAgeDays === null || r.channelAgeDays > Number(f.maxAge))) return false;
    if (f.seed && r.seeds.indexOf(f.seed) === -1) return false;
    if (f.onlyHot && !NR.isHot(r)) return false;
    const t = String(f.text || '').trim().toLowerCase();
    if (t && r.title.toLowerCase().indexOf(t) === -1 && r.channel.toLowerCase().indexOf(t) === -1) return false;
    return true;
  }

  function sortedRows() {
    const rows = allRows.filter(passes);
    const k = sort.key;
    rows.sort(function (a, b) {
      let av = a[k], bv = b[k];
      if (k === 'title' || k === 'channel') {
        av = String(av || '').toLowerCase(); bv = String(bv || '').toLowerCase();
        return (av < bv ? -1 : av > bv ? 1 : 0) * sort.dir;
      }
      if (k === 'publishedAt') { av = a.publishedAt ? Date.parse(a.publishedAt) : null; bv = b.publishedAt ? Date.parse(b.publishedAt) : null; }
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (av === bv) return b.viewsPerDay - a.viewsPerDay;
      return (av - bv) * sort.dir;
    });
    return rows;
  }

  function shortCell(r) {
    const why = NR.shortsReason(r);
    const tag = r.hasShortsTag ? '<sup class="hashtag" title="#shorts in the title or description">#</sup>' : '';
    if (why === 'vertical') return '<span class="v-ok">\u2714</span>' + tag;
    if (why === 'too-long' || why === 'horizontal') return '<span class="v-bad">\u2716</span>' + tag;
    return '<span class="v-q">?</span>' + tag;
  }

  function shortTip(r) {
    const why = NR.shortsReason(r);
    const asp = r.shortsAspect ? 'thumbnail ' + r.shortsAspect : 'no original-aspect thumbnail';
    const dur = (r.durationSec === null || r.durationSec === undefined) ? 'length unknown' : Math.round(r.durationSec) + 's';
    const verdict = why === 'vertical' ? 'Vertical, so a Short'
      : why === 'too-long' ? 'Over 3 minutes, so not a Short'
        : why === 'horizontal' ? 'Horizontal, so not a Short'
          : 'Could not be checked, kept';
    return verdict + ' (' + asp + ', ' + dur + ')' + (r.hasShortsTag ? '; #shorts in the text' : '');
  }

  function shortsStats() {
    const c = { vertical: 0, horizontal: 0, tooLong: 0, unverified: 0, pending: 0 };
    allRows.forEach(function (r) {
      const why = NR.shortsReason(r);
      if (why === 'too-long') c.tooLong++;
      else if (why === 'vertical') c.vertical++;
      else if (why === 'horizontal') c.horizontal++;
      else { c.unverified++; if (r.shortsVerdict === 'pending') c.pending++; }
    });
    return c;
  }

  function rowHtml(r) {
    const hot = NR.isHot(r);
    const badges = [];
    if (r.channelAgeDays !== null && r.channelAgeDays <= Number(S.hot.maxAge || 90)) badges.push('<span class="badge new">NEW CHANNEL</span>');
    if (r.subs !== null && r.subs < Number(S.hot.maxSubs || 50000)) badges.push('<span class="badge small">SMALL</span>');
    if (r.subsHidden) badges.push('<span class="badge hidden">SUBS HIDDEN</span>');
    return '<tr class="' + (hot ? 'hot' : '') + '">' +
      '<td class="c-hot">' + (hot ? '\u2605' : '\u00b7') + '</td>' +
      '<td class="c-title"><div class="tcell">' +
        '<a class="thumbwrap" href="' + esc(r.url) + '" target="_blank" rel="noopener" aria-label="Open this Short on YouTube">' +
        (r.thumbnail ? '<img class="thumb" src="' + esc(r.thumbnail) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : '') +
        '</a>' +
        '<a class="ttl" href="' + esc(r.url) + '" target="_blank" rel="noopener" title="' + esc(r.title) + '">' + esc(r.title) + '</a>' +
        '</div></td>' +
      '<td><a class="ch" href="https://www.youtube.com/channel/' + esc(r.channelId) + '" target="_blank" rel="noopener">' + esc(r.channel) + '</a> ' + badges.join(' ') + '</td>' +
      '<td class="num" data-l="subs">' + fmtNum(r.subs) + '</td>' +
      '<td class="num" data-l="views">' + fmtNum(r.views) + '</td>' +
      '<td class="num" data-l="v/day">' + fmtNum(Math.round(r.viewsPerDay)) + '</td>' +
      '<td class="num ' + (r.ratio && r.ratio >= Number(S.hot.minRatio || 20) ? 'pos' : 'neg') + '" data-l="ratio">' + (r.ratio === null ? '\u2014' : fmtNum(r.ratio) + '\u00d7') + '</td>' +
      '<td class="num" data-l="age">' + fmtAge(r.channelAgeDays) + '</td>' +
      '<td class="num" data-l="date" title="' + esc(r.publishedAt || '') + '">' + fmtDate(r.publishedAt) + '</td>' +
      '<td class="num" data-l="len">' + fmtLen(r.durationSec) + '</td>' +
      '<td class="num c-short" data-l="short" title="' + esc(shortTip(r)) + '">' + shortCell(r) + '</td>' +
      '<td class="seedtag">' + esc(r.seeds.join(', ')) + '</td>' +
      '</tr>';
  }

  function render() {
    const isCh = S.filters.view === 'channels';
    $('tbl').classList.toggle('hidden', isCh);
    $('tblChannels').classList.toggle('hidden', !isCh);
    $('wrapChanMin').classList.toggle('hidden', !isCh);
    const sortLabel = $('sortSel').parentNode;
    if (sortLabel) sortLabel.classList.toggle('hidden', isCh);
    Array.prototype.forEach.call(document.querySelectorAll('#viewTabs button'), function (b) {
      b.classList.toggle('on', b.dataset.view === (isCh ? 'channels' : 'videos'));
    });
    const st = shortsStats();
    const bits = [];
    if (allRows.length) {
      if (S.filters.shortsOnly) bits.push('kept ' + st.vertical + ' vertical');
      bits.push('dropped ' + st.horizontal + ' horizontal');
      bits.push(st.tooLong + ' over 3 min');
      if (st.unverified) bits.push(st.unverified + ' not verified, kept');
    }
    $('shortsStats').textContent = bits.join(' \u00b7 ');
    if (isCh) renderChannels(); else renderVideos();
  }

  function renderVideos() {
    const rows = sortedRows();
    $('tbody').innerHTML = rows.map(rowHtml).join('');
    $('count').textContent = rows.length
      ? (rows.length.toLocaleString('en-US') + ' row' + (rows.length === 1 ? '' : 's') +
        (allRows.length !== rows.length ? ' of ' + allRows.length.toLocaleString('en-US') : ''))
      : (allRows.length ? 'No rows match the filters' : 'No results yet');
    $('empty').classList.toggle('hidden', rows.length > 0 || allRows.length > 0);
  }

  /* ---------- channels view ---------- */
  function channelGroups() {
    const map = new Map();
    allRows.filter(passes).forEach(function (r) {
      let g = map.get(r.channelId);
      if (!g) {
        g = {
          channelId: r.channelId, channel: r.channel, subs: r.subs, subsHidden: r.subsHidden,
          channelAgeDays: r.channelAgeDays, channelPublishedAt: r.channelPublishedAt,
          totalViews: 0, bestViews: 0, count: 0, vpdSum: 0, seeds: [], videos: []
        };
        map.set(r.channelId, g);
      }
      g.totalViews += r.views;
      g.bestViews = Math.max(g.bestViews, r.views);
      g.count++;
      g.vpdSum += r.viewsPerDay;
      r.seeds.forEach(function (sd) { if (g.seeds.indexOf(sd) === -1) g.seeds.push(sd); });
      g.videos.push(r);
    });
    const min = Number(S.filters.chanMinViews || 0);
    const rows = Array.from(map.values()).filter(function (g) { return !min || g.totalViews >= min; });
    rows.forEach(function (g) {
      g.ratio = g.subs ? g.totalViews / g.subs : null;
      g.viewsPerDay = g.count ? g.vpdSum / g.count : 0;
      g.hot = g.subs !== null && g.subs <= Number(S.hot.maxSubs || 50000) && g.totalViews >= Number(S.hot.minViews || 0);
      g.videos.sort(function (a, b) { return b.views - a.views; });
    });
    return rows;
  }

  function sortChannelRows(rows) {
    const k = sortCh.key;
    rows.sort(function (a, b) {
      let av = a[k], bv = b[k];
      if (k === 'channel') {
        av = String(av || '').toLowerCase(); bv = String(bv || '').toLowerCase();
        return (av < bv ? -1 : av > bv ? 1 : 0) * sortCh.dir;
      }
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (av === bv) return b.totalViews - a.totalViews;
      return (av - bv) * sortCh.dir;
    });
    return rows;
  }

  function channelRowHtml(g) {
    const open = openChannels.has(g.channelId);
    const badges = [];
    if (g.channelAgeDays !== null && g.channelAgeDays <= Number(S.hot.maxAge || 90)) badges.push('<span class="badge new">NEW CHANNEL</span>');
    if (g.subsHidden) badges.push('<span class="badge hidden">SUBS HIDDEN</span>');
    let html = '<tr class="chrow' + (g.hot ? ' hot' : '') + (open ? ' open' : '') + '" data-ch="' + esc(g.channelId) + '">' +
      '<td class="c-hot">' + (g.hot ? '\u2605' : '\u00b7') + '</td>' +
      '<td class="c-title"><span class="caret">' + (open ? '\u25be' : '\u25b8') + '</span>' +
      '<a class="ch" href="https://www.youtube.com/channel/' + esc(g.channelId) + '" target="_blank" rel="noopener">' + esc(g.channel) + '</a> ' +
      badges.join(' ') + '</td>' +
      '<td class="num" data-l="subs">' + fmtNum(g.subs) + '</td>' +
      '<td class="num" data-l="total">' + fmtNum(g.totalViews) + '</td>' +
      '<td class="num" data-l="best">' + fmtNum(g.bestViews) + '</td>' +
      '<td class="num" data-l="videos">' + g.count + '</td>' +
      '<td class="num ' + (g.ratio && g.ratio >= Number(S.hot.minRatio || 20) ? 'pos' : 'neg') + '" data-l="ratio">' +
      (g.ratio === null ? '\u2014' : fmtNum(g.ratio) + '\u00d7') + '</td>' +
      '<td class="num" data-l="v/day">' + fmtNum(Math.round(g.viewsPerDay)) + '</td>' +
      '<td class="num" data-l="age">' + fmtAge(g.channelAgeDays) + '</td>' +
      '<td class="seedtag">' + esc(g.seeds.join(', ')) + '</td>' +
      '</tr>';
    if (open) {
      html += '<tr class="chsub"><td colspan="10"><div class="vlist">' + g.videos.map(function (v) {
        return '<a class="vitem" href="' + esc(v.url) + '" target="_blank" rel="noopener">' +
          (v.thumbnail ? '<img class="vthumb" src="' + esc(v.thumbnail) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : '<span class="vthumb"></span>') +
          '<span class="vtitle">' + esc(v.title) + '</span>' +
          '<span class="vnum">' + fmtNum(v.views) + ' views</span>' +
          '<span class="vnum dim">' + fmtNum(Math.round(v.viewsPerDay)) + '/day</span>' +
          '<span class="vnum dim">' + fmtLen(v.durationSec) + '</span>' +
          '</a>';
      }).join('') + '</div></td></tr>';
    }
    return html;
  }

  function renderChannels() {
    const rows = sortChannelRows(channelGroups());
    $('tbodyCh').innerHTML = rows.map(channelRowHtml).join('');
    const vids = allRows.filter(passes).length;
    $('count').textContent = rows.length
      ? (rows.length.toLocaleString('en-US') + ' channel' + (rows.length === 1 ? '' : 's') + ' from ' + vids.toLocaleString('en-US') + ' videos')
      : (allRows.length ? 'No channels match the filters' : 'No results yet');
    $('empty').classList.toggle('hidden', rows.length > 0 || allRows.length > 0);
  }

  function channelsCsv() {
    const rows = sortChannelRows(channelGroups());
    const head = ['hot', 'channel', 'channel_id', 'subscribers', 'total_views', 'best_video_views', 'matched_videos',
      'views_per_sub', 'views_per_day', 'channel_age_days', 'channel_created', 'seeds', 'channel_url'];
    const q = function (v) {
      const t = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };
    const lines = [head.join(',')];
    rows.forEach(function (g) {
      lines.push([g.hot ? 1 : 0, g.channel, g.channelId, g.subs, g.totalViews, g.bestViews, g.count,
        g.ratio === null ? '' : g.ratio.toFixed(1), Math.round(g.viewsPerDay),
        g.channelAgeDays === null ? '' : Math.round(g.channelAgeDays), g.channelPublishedAt || '',
        g.seeds.join(' / '), 'https://www.youtube.com/channel/' + g.channelId].map(q).join(','));
    });
    return lines.join('\r\n');
  }

  /* ---------- csv ---------- */
  function csvText() {
    const rows = sortedRows();
    const head = ['hot', 'title', 'channel', 'channel_id', 'subscribers', 'views', 'views_per_day', 'views_per_sub',
      'channel_age_days', 'channel_created', 'published_at', 'duration_sec', 'likes', 'comments', 'seeds', 'shorts_reason', 'shorts_aspect', 'has_shorts_tag', 'thumbnail', 'url'];
    const q = function (v) {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [head.join(',')];
    rows.forEach(function (r) {
      lines.push([NR.isHot(r) ? 1 : 0, r.title, r.channel, r.channelId, r.subs, r.views, Math.round(r.viewsPerDay),
        r.ratio === null ? '' : r.ratio.toFixed(1), r.channelAgeDays === null ? '' : Math.round(r.channelAgeDays),
        r.channelPublishedAt || '', r.publishedAt || '', r.durationSec, r.likes, r.comments,
        r.seeds.join(' / '), NR.shortsReason(r), r.shortsAspect || '', r.hasShortsTag ? 1 : 0,
        r.thumbnail || '', r.url].map(q).join(','));
    });
    return lines.join('\r\n');
  }

  function download(name, text, mime) {
    try {
      const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
      return true;
    } catch (e) { return false; }
  }

  function exportCsv() {
    const isCh = S.filters.view === 'channels';
    const n = isCh ? sortChannelRows(channelGroups()).length : sortedRows().length;
    if (!n) { status('Nothing to export: no rows match.'); return; }
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const name = 'niche-radar-' + (isCh ? 'channels-' : '') + stamp + '.csv';
    const ok = download(name, isCh ? channelsCsv() : csvText(), 'text/csv;charset=utf-8');
    status(ok ? 'Exported ' + n + (isCh ? ' channels' : ' rows') + ' to CSV.'
      : 'Download blocked by the browser. Use the browser menu to save the page.');
  }

  /* ---------- run ---------- */
  let running = false;

  async function run() {
    if (running) return;
    const seeds = NR.parseSeeds($('seeds').value);
    if (!seeds.length) { status('Type at least one seed.'); return; }
    if (!S.settings.demo && !String(S.settings.apiKey || '').trim()) {
      openPanel('settings');
      $('testResult').className = 'hint bad';
      $('testResult').textContent = 'No key yet. Paste one above, or switch demo mode on.';
      return;
    }
    const est = NR.estimateUnits(seeds);
    if (est > NR.remaining()) {
      alert('Not enough quota left today.\n\nThis run needs about ' + est + ' units and you have ' + NR.remaining() +
        ' left of ' + NR.cap() + '.\n\nRun fewer seeds, wait for the reset (midnight US Pacific), or raise the daily limit in Settings.');
      return;
    }
    if (est >= Number(S.settings.warnUnits || 1200)) {
      const ok = confirm('This run will spend about ' + est + ' units of your ' + NR.cap() +
        ' daily units (' + seeds.length + ' seeds \u00d7 100 for search, plus a few for the lookups).\n\n' +
        NR.remaining() + ' units left today.\n\nRun it?');
      if (!ok) return;
    }

    running = true;
    $('btnRun').disabled = true;
    $('progress').classList.remove('hidden');
    $('errors').classList.add('hidden');
    const started = Date.now();

    try {
      const res = await NR.run(seeds, function (p) {
        const pct = ((p.index + (p.phase === 'cache' ? 1 : 0.5)) / p.total) * 100;
        $('pbar').style.width = Math.min(100, pct) + '%';
        const verb = p.phase === 'cache' ? 'cached' : p.phase === 'search' ? 'searching' : 'reading ' + (p.found || 0) + ' videos';
        $('ptext').textContent = (p.index + 1) + '/' + p.total + ' \u00b7 ' + p.seed + ' \u00b7 ' + verb;
        renderQuota();
      });
      allRows = NR.applyShortsVerdict(res.rows);
      const needCheck = allRows.some(function (r) {
        return r.shortsVerdict === 'pending' && (r.durationSec === null || r.durationSec <= NR.SHORTS_LIMIT);
      });
      if (needCheck) {
        $('progress').classList.remove('hidden');
        $('ptext').textContent = 'checking which ones are really Shorts\u2026';
        await NR.verifyShorts(allRows, function (d, n) {
          $('pbar').style.width = Math.round((d / n) * 100) + '%';
          $('ptext').textContent = 'checking Shorts ' + d + '/' + n + (NR.state.settings.demo ? ' (demo data)' : '');
        });
        NR.applyShortsVerdict(allRows);
      }
      renderQuota();
      render();
      const secs = ((Date.now() - started) / 1000).toFixed(1);
      status(res.rows.length + ' videos from ' + seeds.length + ' seed' + (seeds.length === 1 ? '' : 's') + ' in ' + secs + 's' +
        (res.cached ? ' \u00b7 ' + res.cached + ' seed' + (res.cached === 1 ? '' : 's') + ' from cache (free)' : '') +
        (S.settings.demo ? ' \u00b7 DEMO DATA' : ''));
      if (res.errors.length) {
        const box = $('errors');
        box.innerHTML = res.errors.map(function (e) {
          return '<div><b>' + esc(e.seed) + '</b> \u2014 ' + esc(e.message) + '</div>';
        }).join('');
        box.classList.remove('hidden');
      }
      fillSeedFilter(seeds);
      renderSaved();
    } catch (e) {
      status('Run failed: ' + (e.message || e));
    } finally {
      running = false;
      $('btnRun').disabled = false;
      $('progress').classList.add('hidden');
      $('pbar').style.width = '0';
      renderQuota();
      NR.persist();
    }
  }

  function fillSeedFilter(seeds) {
    const sel = $('fSeed');
    const cur = S.filters.seed || '';
    const opts = ['<option value="">all seeds</option>'].concat(seeds.map(function (s) {
      return '<option value="' + esc(s) + '"' + (s === cur ? ' selected' : '') + '>' + esc(s) + '</option>';
    }));
    sel.innerHTML = opts.join('');
  }

  /* ---------- panels ---------- */
  function openPanel(which) {
    $('scrim').classList.remove('hidden');
    $(which === 'settings' ? 'settingsPanel' : 'savedPanel').classList.remove('hidden');
  }
  function closePanels() {
    $('scrim').classList.add('hidden');
    $('settingsPanel').classList.add('hidden');
    $('savedPanel').classList.add('hidden');
  }

  function fillSettingsInputs() {
    $('apiKey').value = S.settings.apiKey || '';
    $('perSeed').value = String(S.settings.perSeed || 50);
    $('dailyQuota').value = String(S.settings.dailyQuota || 10000);
    $('cacheHours').value = String(S.settings.cacheHours === 0 ? 0 : (S.settings.cacheHours || 6));
    $('warnUnits').value = String(S.settings.warnUnits || 1200);
    $('demoMode').checked = !!S.settings.demo;
  }

  function saveSettings() {
    const wasDemo = !!S.settings.demo;
    S.settings.apiKey = $('apiKey').value.trim();
    S.settings.perSeed = Number($('perSeed').value) || 50;
    S.settings.dailyQuota = Math.max(100, Number($('dailyQuota').value) || 10000);
    S.settings.cacheHours = Math.max(0, Number($('cacheHours').value));
    S.settings.warnUnits = Math.max(0, Number($('warnUnits').value));
    S.settings.demo = $('demoMode').checked;
    if (wasDemo !== S.settings.demo) { NR.quota().used = 0; }
    NR.persist();
    renderQuota(); renderBanners(); updateEstimate();
    status('Settings saved.');
    closePanels();
  }

  async function testKey() {
    const btn = $('btnTest'), out = $('testResult');
    btn.disabled = true;
    out.className = 'hint';
    out.textContent = 'Checking\u2026';
    const before = { apiKey: S.settings.apiKey, demo: S.settings.demo };
    S.settings.apiKey = $('apiKey').value.trim();
    S.settings.demo = $('demoMode').checked;
    try {
      const msg = await NR.testKey();
      out.className = 'hint ok';
      out.textContent = msg;
    } catch (e) {
      out.className = 'hint bad';
      out.textContent = (e.message || String(e));
    } finally {
      S.settings.apiKey = before.apiKey; S.settings.demo = before.demo;
      btn.disabled = false;
      renderQuota();
    }
  }

  /* ---------- saved searches ---------- */
  function currentSearch() {
    return {
      name: ($('saveName').value || '').trim(),
      seeds: NR.parseSeeds($('seeds').value).join('\n'),
      region: $('region').value, lang: $('lang').value,
      windowDays: Number($('window').value) || 7,
      perSeed: Number(S.settings.perSeed) || 50,
      at: Date.now()
    };
  }
  function saveSearch() {
    const cur = currentSearch();
    if (!cur.seeds) { status('Nothing to save: no seeds typed.'); return; }
    if (!cur.name) cur.name = cur.seeds.split('\n')[0] + (cur.seeds.split('\n').length > 1 ? ' +' + (cur.seeds.split('\n').length - 1) : '');
    S.saved = [cur].concat(S.saved.filter(function (s) { return s.name !== cur.name; })).slice(0, 40);
    NR.persist();
    $('saveName').value = '';
    renderSaved();
  }
  function renderSaved() {
    const box = $('savedList');
    if (!S.saved.length) { box.innerHTML = '<p class="hint">No saved searches yet.</p>'; return; }
    box.innerHTML = S.saved.map(function (s, i) {
      return '<div class="saveditem"><div class="name">' + esc(s.name) + '</div>' +
        '<div class="meta">' + esc(s.seeds.replace(/\n/g, ', ')) + ' \u00b7 ' + esc(s.region) + ' \u00b7 ' + esc(s.lang) +
        ' \u00b7 ' + s.windowDays + 'd</div>' +
        '<div class="acts"><button class="ghost" data-run="' + i + '" type="button">Run</button>' +
        '<button class="ghost" data-load="' + i + '" type="button">Load</button>' +
        '<button class="ghost" data-del="' + i + '" type="button">Delete</button></div></div>';
    }).join('');
  }
  function loadSaved(i) {
    const s = S.saved[i];
    if (!s) return;
    $('seeds').value = s.seeds;
    $('region').value = s.region;
    $('lang').value = s.lang;
    $('window').value = String(s.windowDays);
    S.seeds = s.seeds; S.settings.region = s.region; S.settings.lang = s.lang; S.settings.windowDays = s.windowDays;
    NR.persist();
    closePanels();
    status('Loaded "' + s.name + '".');
  }

  /* ---------- wiring ---------- */
  function fillSelects() {
    $('region').innerHTML = REGIONS.map(function (r) { return '<option value="' + r[0] + '">' + r[1] + '</option>'; }).join('');
    $('lang').innerHTML = LANGS.map(function (l) { return '<option value="' + l[0] + '">' + l[1] + '</option>'; }).join('');
    $('region').value = S.settings.region || 'any';
    $('lang').value = S.settings.lang || 'en';
    $('window').value = String(S.settings.windowDays || 7);
  }

  function fillPresets() {
    $('presets').innerHTML = PRESETS.map(function (p) {
      return '<button class="chip" type="button" data-preset="' + esc(p) + '">' + esc(p) + '</button>';
    }).join('');
  }

  function restoreInputs() {
    $('seeds').value = S.seeds || '';
    $('tMinViews').value = S.hot.minViews;
    $('tMaxSubs').value = S.hot.maxSubs;
    $('tMinRatio').value = S.hot.minRatio;
    $('tMaxAge').value = S.hot.maxAge;
    $('onlyHot').checked = !!S.filters.onlyHot;
    $('fText').value = S.filters.text || '';
    $('fMinViews').value = S.filters.minViews || '';
    $('fMaxSubs').value = S.filters.maxSubs || '';
    $('fMinRatio').value = S.filters.minRatio || '';
    $('fMaxAge').value = S.filters.maxAge || '';
    $('fShorts').checked = S.filters.shortsOnly !== false;
    $('fChanMinViews').value = (S.filters.chanMinViews === 0 || S.filters.chanMinViews) ? S.filters.chanMinViews : 1000000;
    $('sortSel').value = S.filters.sort || 'viewsPerDay';
    sort.key = S.filters.sort || 'viewsPerDay';
  }

  function readFilters() {
    S.filters.text = $('fText').value;
    S.filters.minViews = Number($('fMinViews').value) || 0;
    S.filters.maxSubs = Number($('fMaxSubs').value) || 0;
    S.filters.minRatio = Number($('fMinRatio').value) || 0;
    S.filters.maxAge = Number($('fMaxAge').value) || 0;
    S.filters.seed = $('fSeed').value;
    S.filters.chanMinViews = Number($('fChanMinViews').value) || 0;
    S.filters.onlyHot = $('onlyHot').checked;
    S.filters.shortsOnly = $('fShorts').checked;
    S.hot.minViews = Number($('tMinViews').value) || 0;
    S.hot.maxSubs = Number($('tMaxSubs').value) || 0;
    S.hot.minRatio = Number($('tMinRatio').value) || 0;
    S.hot.maxAge = Number($('tMaxAge').value) || 0;
    S.settings.region = $('region').value;
    S.settings.lang = $('lang').value;
    S.settings.windowDays = Number($('window').value) || 7;
    S.seeds = $('seeds').value;
  }

  function updateEstimate() {
    const el = $('est');
    if (!el) return;
    const seeds = NR.parseSeeds($('seeds').value);
    if (!seeds.length) { el.textContent = ''; return; }
    const est = NR.estimateUnits(seeds);
    el.textContent = seeds.length + ' seed' + (seeds.length === 1 ? '' : 's') + ' \u00b7 ' +
      (est ? '\u2248' + est.toLocaleString('en-US') + ' units' : 'all cached, free');
  }

  let saveTimer = null;
  function touch() {
    readFilters();
    render();
    updateEstimate();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { NR.persist(); }, 400);
  }

  function init() {
    fillSelects();
    fillPresets();
    restoreInputs();
    fillSettingsInputs();
    renderQuota();
    renderBanners();
    renderSaved();
    render();
    updateEstimate();

    $('btnRun').addEventListener('click', run);
    $('btnCsv').addEventListener('click', exportCsv);
    $('btnClear').addEventListener('click', function () {
      allRows = []; render(); status('Cleared. Cached seeds are still cached, so a re-run of them is free.');
    });
    $('btnSettings').addEventListener('click', function () { fillSettingsInputs(); openPanel('settings'); });
    $('btnSaved').addEventListener('click', function () { renderSaved(); openPanel('saved'); });
    $('scrim').addEventListener('click', closePanels);
    Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (b) {
      b.addEventListener('click', closePanels);
    });
    $('btnSaveSettings').addEventListener('click', saveSettings);
    $('btnTest').addEventListener('click', testKey);
    $('btnEye').addEventListener('click', function () {
      const f = $('apiKey');
      f.type = f.type === 'password' ? 'text' : 'password';
      $('btnEye').textContent = f.type === 'password' ? 'Show' : 'Hide';
    });
    $('btnResetQuota').addEventListener('click', function () {
      NR.quota().used = 0; NR.persist(); renderQuota();
      $('testResult').className = 'hint';
      $('testResult').textContent = 'Today\u2019s counter reset to 0.';
    });
    $('btnSaveSearch').addEventListener('click', saveSearch);
    $('savedList').addEventListener('click', function (ev) {
      const t = ev.target;
      if (t.dataset.run !== undefined) { loadSaved(Number(t.dataset.run)); run(); }
      else if (t.dataset.load !== undefined) { loadSaved(Number(t.dataset.load)); }
      else if (t.dataset.del !== undefined) { S.saved.splice(Number(t.dataset.del), 1); NR.persist(); renderSaved(); }
    });
    $('presets').addEventListener('click', function (ev) {
      const p = ev.target.dataset && ev.target.dataset.preset;
      if (!p) return;
      const cur = NR.parseSeeds($('seeds').value);
      if (cur.map(function (s) { return s.toLowerCase(); }).indexOf(p.toLowerCase()) === -1) cur.push(p);
      $('seeds').value = cur.join('\n');
      touch();
    });
    ['tMinViews', 'tMaxSubs', 'tMinRatio', 'tMaxAge', 'onlyHot', 'fText', 'fMinViews', 'fMaxSubs',
      'fMinRatio', 'fMaxAge', 'fSeed', 'fShorts', 'region', 'lang', 'window', 'seeds', 'fChanMinViews'].forEach(function (id) {
        const el = $(id);
        el.addEventListener('input', touch);
        el.addEventListener('change', touch);
      });
    $('sortSel').addEventListener('change', function () {
      sort.key = $('sortSel').value; sort.dir = -1; touch();
    });
    Array.prototype.forEach.call(document.querySelectorAll('thead th[data-sort]'), function (th) {
      th.addEventListener('click', function () {
        const k = th.dataset.sort;
        const isCh = th.closest('table').id === 'tblChannels';
        const st = isCh ? sortCh : sort;
        if (st.key === k) st.dir = -st.dir;
        else st.key = k, st.dir = (k === 'title' || k === 'channel' || (isCh && (k === 'subs' || k === 'channelAgeDays'))) ? 1 : -1;
        if (!isCh) {
          const sel = $('sortSel');
          if (Array.prototype.some.call(sel.options, function (o) { return o.value === k; })) sel.value = k;
        }
        touch();
      });
    });
    $('viewTabs').addEventListener('click', function (ev) {
      const v = ev.target.dataset && ev.target.dataset.view;
      if (!v || v === S.filters.view) return;
      S.filters.view = v;
      openChannels = new Set();
      NR.persist();
      render();
    });
    $('tbodyCh').addEventListener('click', function (ev) {
      if (ev.target.closest('a')) return;
      const tr = ev.target.closest('tr.chrow');
      if (!tr) return;
      const id = tr.dataset.ch;
      if (openChannels.has(id)) openChannels.delete(id); else openChannels.add(id);
      render();
    });
    document.addEventListener('error', function (e) {
      const t = e.target;
      if (t && t.classList && t.classList.contains('thumb')) t.style.display = 'none';
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closePanels();
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') run();
    });
    window.addEventListener('storage', function (e) { if (e.key === NR.LS_KEY) { renderQuota(); renderBanners(); } });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
