# Sonoro — music player frontend for Jellyfin

A working React frontend implementing the Sonoro design: dark neutral surfaces,
an electric-lime accent, all-grotesque type (Space Grotesk + Hanken Grotesk).
Built with **React 18 + Vite + React Router**.

## Run it

```bash
cd sonoro-app
npm install
npm run dev
```

Then open http://localhost:5173 (Vite opens it for you).

```bash
npm run build     # production bundle in dist/
npm run preview   # serve the production build
```

## What's included

A real, navigable app — not static mockups. Every page is a route, the player
state is shared app-wide, and interactions work.

| Route | Page |
|-------|------|
| `/onboarding` | Connect-to-server (broad, unboxed) |
| `/login` | Split-screen sign-in |
| `/` | Home / Discover (refined sidebar + hero + grids) |
| `/music` | Albums browse with filters |
| `/album/:id` | Album detail (full-bleed tinted header + tracklist) |
| `/artist/:id` | Artist (banner + tabs + top songs + discography) |
| `/playlist/:id` | Playlist detail |
| `/favorites` | Liked Songs (smart playlist) |
| `/search` | Search (empty state ↔ live results) |
| `/settings` | Preferences (theme + **live accent switcher** + toggles) |
| `/queue` | Queue (now playing + up next, remove tracks) |
| `/now-playing` | Full-screen player + queue panel |

### Working behaviour
- **Persistent player bar** — play/pause, prev/next, scrub, volume, like, shuffle/repeat.
- **Shared player state** (`src/player.jsx`) with simulated playback progress, persisted to `localStorage`.
- Click any track / album / playlist play button to load it into the queue.
- **Like** toggles update the Favorites page live.
- **Settings → Accent** swaps the `--acc` token at runtime — recolours the whole app instantly (try Violet / Blue / Pink / Red / Orange).

## Structure

```
src/
  main.jsx            app entry (Router + PlayerProvider)
  App.jsx             route table
  styles.css          design tokens (:root) + all component styles
  data.js             mock library (maps to Jellyfin /Items, /Artists, /Albums)
  player.jsx          PlayerContext: queue, playback, likes, persistence
  components/
    Layout.jsx        app shell (Sidebar + Outlet + PlayerBar)
    Sidebar.jsx  PlayerBar.jsx  Icon.jsx  Cover.jsx  AlbumCard.jsx  TrackRow.jsx
  pages/              one file per route (see table above)
```

## Imagery — Pexels API (runtime)
Album/artist/playlist covers, page headers and the onboarding/login/home
backgrounds are pulled live from the **Pexels** stock library at runtime.

- `src/pexels.js` — the client. Calls `GET https://api.pexels.com/v1/search`
  with an `Authorization: <API_KEY>` header, one request per *query term*
  (`per_page` fills a whole category), and **caches results in localStorage**
  (`sonoro_pexels_v2`) so covers don't re-fetch. A per-item key hashes into the
  returned array, so different albums/artists sharing a query term still get
  different photos. Exposes `usePexels()` and `usePexelsImage(kind, key, field)`.
- `src/components/Cover.jsx` maps a content `kind` (album / artist / playlist /
  genre) to a query and renders the photo, falling back to the seeded gradient
  (and the photo's `avg_color`) while it loads or if the API is unavailable.
- `src/components/PexBg.jsx` does the same for full-bleed backgrounds/headers.
- **Rate limit:** Pexels allows 200 req/hour, 20k/month — the per-query caching
  keeps the whole app at roughly a dozen requests total.
- **Attribution:** Pexels guidelines ask you to credit Pexels (and ideally the
  photographer). A "Imagery via Pexels" credit is shown on onboarding; the
  photographer name is available on each photo (`photo.photographer`).
- The API key lives in `src/pexels.js`. For production, proxy the key through a
  small backend rather than shipping it in the client bundle.

To go back to bundled/static art, point `Cover`/`PexBg` at the files in
`public/img/` instead of the `usePexels*` hooks.

## Wiring to a real Jellyfin server
1. Replace the mock arrays in `src/data.js` with calls to the Jellyfin REST API
   (`/Users/{id}/Items?IncludeItemTypes=MusicAlbum`, `/Artists`, `/Playlists`, …).
2. Swap the Pexels covers for real artwork: in `Cover.jsx` use `<img>` with
   `/Items/{id}/Images/Primary` URLs (the Pexels layer is only a stand-in until
   your server has art).
3. Point the audio element at `/Audio/{id}/universal` and replace the simulated
   progress timer in `player.jsx` with a real `<audio>` element's `timeupdate`.
4. Use the server address captured on `/onboarding` + an access token from `/login`.

## Design notes
- Tokens live in `:root` in `styles.css` — change `--acc` to rebrand.
- The companion file `Sonoro Player.dc.html` (in the parent project) shows every
  page in 3+ design variants; this app implements the most refined one per page.
- Fonts load from Google Fonts in `index.html`.
