# Niche Radar

Finds YouTube Shorts that pulled huge views on channels that are new or have few subscribers. That mix is the signal for a niche that is heating up right now: the videos win, the channels have not built an audience yet.

You type seeds (niches or keywords), pick a region, a language and a window (7 / 14 / 30 days), and it returns a sortable table you filter yourself. Nothing is curated for you.

Two ways to run it, same code:

| | How | Needs |
|---|---|---|
| **Desktop (Windows)** | Double-click **`Start Niche Radar.bat`** | Nothing. Edge or Chrome, which Windows already has. |
| **Web** | Put this folder on GitHub Pages, open the link | Nothing but a browser |

---

## 1. Get a YouTube API key (free, about 2 minutes)

1. Go to **console.cloud.google.com** and create a project (any name).
2. **APIs & Services → Library** → search **YouTube Data API v3** → **Enable**.
3. **APIs & Services → Credentials** → **Create credentials** → **API key**.
4. Copy the key (it starts with `AIza`).

Then open the app → **Settings** → paste the key → **Test key**. It should say "Key works".

**Key restrictions (this is where people get stuck):**

- **Desktop app:** leave *Application restrictions* = **None**. A page opened from a file on disk has no web address, so any referrer restriction blocks it.
- **Web version on GitHub Pages:** set *Application restrictions* = **HTTP referrers** and add `yourname.github.io/*`. Otherwise anyone who finds your key can spend your quota.
- Do **not** restrict the key to "YouTube Data API v3" only if you later see 403s; the key needs the API enabled, not necessarily restricted.

The key is stored in your own browser only (localStorage, or the `profile` folder next to the launcher). It is never sent anywhere except `googleapis.com`. There is no server and no account in this tool.

---

## 2. Desktop app (Windows)

1. Keep the whole folder together.
2. Double-click **`Start Niche Radar.bat`**.

It opens in its own window (no address bar, no tabs), using a `profile` folder inside the app folder. That folder is where your key, settings, saved searches and cache live. Delete it to reset everything.

If Windows shows a SmartScreen or "unknown app" note, that is because the file came from the internet: *More info → Run anyway*. The `.bat` only starts your browser on a local file; you can open it in Notepad and read every line.

**Moving it to another PC:** copy the folder. If you do not want to carry the key, copy everything except `profile`.

---

## 3. Web version (GitHub Pages)

1. Create a repository on GitHub and upload **all files in this folder** (keep `css/` and `js/`).
2. Repo → **Settings → Pages** → *Source*: **Deploy from a branch** → Branch: **main**, folder **/ (root)** → Save.
3. After a minute your site is at `https://yourname.github.io/repo-name/`.
4. Open it, **Settings**, paste the key, **Test key**.

The page is static: no build step, no server, no framework. Everything runs in the browser. On a phone the results turn into one card per row (picture, title, then the numbers) instead of a wide table.

---

## 4. Using it

- **Seeds** — one per line or comma separated. Every seed is one search. Click a preset chip to add it.
- **Region / Language / Window** — `Worldwide` + `English` casts the widest net. Use `Morocco` + `Arabic` to see what is trending in Arabic.
- **Hot rule** — a row is starred when **any** of these is true:
  - views ≥ 1,000,000 **and** subscribers ≤ 50,000, or
  - views ÷ subscribers ≥ 20, or
  - the channel was created less than 90 days ago.

  All four numbers are editable, and *Only hot* hides everything else.
- **Filters** below the rule are hard filters on the same table (min views, max subs, min ratio, max channel age, text, seed).
- **Thumbnail** — every row shows the Short's own picture (YouTube's 320×180 still), lazy-loaded so 200 rows do not fire 200 requests at once, with a neutral block when a video has no image. Click the picture to open the video, same as the title.
- **Sort** — click any column header. Default is views per day, which is the fairest trend measure: a 3-day-old Short with 2M views is hotter than a 3-week-old one with the same views.
- **Export CSV** — exports exactly what you see, after filters and sort.
- **Saved** — saves the current seeds + region + language + window under a name, so you can re-run it in one click.
- **Ctrl+Enter** runs the search. **Esc** closes a panel.

**Videos / Channels.** The two tabs above the results switch between the videos themselves and the channels behind them. Channels view groups the same results by channel and shows, per channel: subscribers, total views of its matched videos, best video, how many videos matched, views per subscriber, views per day, channel age, and which seeds found it. It opens sorted by **subscribers, lowest first**, with a **min total views** filter (1,000,000 by default), so the first thing you see is small channels doing millions. Click a channel row to expand it and see the exact clips that did it, with their thumbnails, views, views per day and length. Every column sorts, the CSV exports whichever table you are looking at, and nothing here costs extra quota: it is all built from the videos and channels already fetched for the run.

---

## 5. Quota: read this once

Google's free default is **10,000 units per day**, resetting at midnight US Pacific. The project your key lives in is capped at **3,000 units a day** (Google Cloud -> IAM & Admin -> Quotas -> YouTube Data API v3, Queries per day), so expect about **29 seeds a day**. If you ever need more, raise that cap in the same place.

| Call | Units |
|---|---|
| `search.list` (one per seed) | **100** |
| `videos.list` (all 50 results at once) | 1 |
| `channels.list` (all channels at once) | 1 |

So **one seed ≈ 102 units**, and a fresh day allows about **98 seeds** in total. That is why:

- The header shows units spent today and what is left.
- The button shows the estimated cost of the seeds you typed before you press it.
- A run above the warn threshold asks first (editable in Settings).
- Results are **cached** (6 hours by default, per seed + region + language + window). Re-running the same seed inside that window costs **nothing** and is marked "cached" in the status line. Change the seed, region, language or window and it is a new search.
- The counter in this app is an estimate of what it spent; Google's own count is in **Google Cloud → APIs & Services → Quotas**. If the two drift apart (another tool using the same key), use *Reset today's counter* in Settings.

---

## 6. How it decides something is really a Short

YouTube's API has no "Shorts only" filter, and `videoDuration=short` only means *under 4 minutes*, so 16:9 videos slip in. The tool checks every candidate itself, with no API quota:

1. **Aspect, from the video's own picture.** It loads `i.ytimg.com/vi/<id>/oardefault.jpg`, the video's *original-aspect* thumbnail, and reads its width and height. Every Short tested comes back portrait (1080×1920); every 16:9 video comes back landscape (or the 120×90 default). Portrait = Short, landscape = not.
2. **Length.** 3 minutes or less. A vertical upload longer than that is not a Short.
3. **The `#shorts` tag** in the title or description is shown as a small `#` next to the tick, as a secondary hint only.

The **Shorts only** toggle (on by default) applies 1 and 2, and the line under the filters says exactly what it did: `kept 100 vertical · dropped 39 horizontal · 55 over 3 min · 6 not verified, kept`. If a thumbnail cannot be loaded at all, the row is kept and marked `?` rather than silently dropped. Results are cached per video id, so the check is paid once and later runs are instant. Cost of the check: one image per video, about 2 KB for an ordinary video and about 150 KB for a real Short, so a first run over 200 videos moves roughly 20-30 MB; nothing goes to your API quota. The `Short` column shows ✔ (verified), ✖ (not a Short) and ? (could not check).

Why not oEmbed: `https://www.youtube.com/oembed` returns `thumbnail_width`/`thumbnail_height` of **480×360 for Shorts and for ordinary 16:9 videos alike** (checked on 28 Shorts and 18 long videos, in every URL form). It cannot tell them apart, so the tool does not use it for this.

## 7. What this tool cannot do (so you are not surprised)

- **The API has no "Shorts only" filter.** Section 6 is how the tool covers that gap itself. It is a very strong signal, not an official one: a video uploaded as portrait but published before Shorts existed, or a vertical video over 3 minutes, will be judged by those two rules.
- **Views are lifetime totals**, not views inside your window. Views/day is the average since publishing, so a video that blew up on day 2 and died reads the same as one still climbing.
- **Search is not exhaustive.** `search.list` returns at most ~500 results per query and samples them; two identical runs can return different videos. Different seeds and windows will surface different things, which is why you get many rows to filter instead of a verdict.
- **Hidden subscriber counts.** Some channels hide subscribers; those rows show `—` for subscribers and views/subs, and can still be starred by channel age.
- **`order=viewCount` is Google's ordering, not yours.** It is a good starting point but it is not "the most viewed Shorts in the world this week".
- **Channel creation date** comes from the channel's `publishedAt`. Channels that were renamed or transferred keep their original date.

---

## 8. Files

```
index.html                  the app (one page)
css/styles.css              styling
js/engine.js                YouTube calls, quota, cache, scoring, Shorts check
js/demo.js                  fake data for demo mode
js/app.js                   table, filters, sorting, CSV, saved searches
Start Niche Radar.bat       Windows launcher (double-click this)
README.md                   this file
```

## 9. Troubleshooting

| What you see | What it means |
|---|---|
| "The key was rejected as invalid" | Wrong or deleted key. Copy it again from Google Cloud → Credentials. |
| "YouTube Data API v3 is not enabled" | Enable the API on the project that owns the key (Library → YouTube Data API v3 → Enable). |
| "This key has an application restriction that blocks this page" | Desktop: set restrictions to **None**. Web: add `yourname.github.io/*` as an HTTP referrer. |
| "The daily quota for this key is used up" | The daily cap is spent: 3,000 units for this project. Resets midnight US Pacific. Run fewer seeds tomorrow, or use cache. |
| Table stays empty, no error | Every seed returned 0 results: the seed is too narrow, or the window too short, or the language filter excludes it. |
| Demo mode on | Every row is fake, generated in the page, including the Shorts verdicts. Nothing is sent to YouTube. Turn it off in Settings. |
| Rows marked `?` in the Short column | The video's thumbnail did not load, so the aspect could not be read. The row is kept rather than dropped; click the title to check it by hand. |
