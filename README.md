# ParkKhoj

Which parking app works here? A web app that detects your location and shows the right parking app (PayByPhone, HotSpot, Honk, ParkMobile…) for that spot in Vancouver.

## Stack

Next.js (App Router) with React and TypeScript, CSS Modules, Turf.js for location matching in the browser, Vercel Analytics (page views), hosted on Vercel. No backend in V1.

## Docs

| Doc | What's in it |
|---|---|
| [PLAN.md](PLAN.md) | V1 decisions, build steps with progress ticks, and what's needed from the project owner |
| [docs/data-design.md](docs/data-design.md) | Data sources, stored file formats, runtime types, how lots are merged and matched |
| [docs/architecture.excalidraw](docs/architecture.excalidraw) | Editable data-flow diagram (open with the Excalidraw VS Code extension or excalidraw.com) |

## Architecture

![ParkKhoj V1 data flow: sources, files in the repo, and what runs in the browser](docs/image.png)

### V1

The app is a single static page plus metadata. There is no server, database or API: everything runs in the browser or is served as static files from Vercel.

```
src/app/
  layout.tsx        Root HTML shell: metadata, theme colour, lang="en-CA", Vercel <Analytics />
  page.tsx          Home page (/)
  page.module.css   Styles for the home page
  globals.css       Shared design tokens (colours, spacing, fonts)
  manifest.ts       Web app manifest (served at /manifest.webmanifest) for add-to-home-screen
  icon.svg, apple-icon.png   App icons, served by Next.js automatically
public/             Static files (manifest icons)
```

**Routing.** The App Router uses the folders under `src/app/` as routes; there is no router config file. A folder becomes a URL segment, and it is a route only once it has a `page.tsx` (for example `src/app/about/page.tsx` → `/about`, `src/app/spot/[id]/page.tsx` → `/spot/123`). `layout.tsx` wraps every page beneath it. For navigation, use `<Link>` from `next/link`, or `useRouter()` from `next/navigation` in `"use client"` components.

**Config.** `next.config.ts` turns on `cacheComponents` and `partialPrefetching`. This Next.js version differs from older releases, so check `node_modules/next/dist/docs/` before relying on older patterns.

**Tests.** Vitest runs `src/**/*.test.ts`. The `@/` import alias points to `src/`.

### Data

Not built yet. All data ships as static files in the repo, built by scripts and refreshed weekly by a GitHub Action. Details are in [docs/data-design.md](docs/data-design.md).

| File | Holds | Source |
|---|---|---|
| `public/data/meters.geojson` | City street meters with their 5-digit pay code (loaded at runtime) | City of Vancouver open data, via `scripts/build-meters.mjs` |
| `src/data/lots.osm.geojson` | Parking lot outlines, operator, lot number, app tags | OpenStreetMap, via `scripts/build-lots.mjs` |
| `src/data/lots-overrides.json` | Hand-checked lots: accepted apps and zone codes from the signs | Hand-entered |
| `src/data/operators.json` | Operator → default apps (EasyPark, Impark, Indigo, City of Vancouver…) | Curated |
| `src/data/providers.json` | App names, checkout links, app store links | Each provider's site |

**A lot's apps** come from the most trusted source available: a hand-checked override, then OSM `payment:*` tags, then the operator's default apps, otherwise the operator name only with the report link. The screen shows which one the answer came from.

**Credits:** the app shows "© OpenStreetMap contributors" (ODbL) and "Contains information licensed under the Open Government Licence – Vancouver".

### Planned V1 flow

Not built yet. Location matching will run entirely in the browser against the data files above:

```
Browser GPS (navigator.geolocation) → position + accuracy
        ▼
Accuracy check
  ≤ 50 m              → show the match
  50–150 m            → best guess + "Not sure? Pick your spot" list
  > 150 m or denied   → list only
        ▼
Matcher (Turf.js)
  1. Lots: point inside a lot polygon?   (@turf/boolean-point-in-polygon)
  2. Street meters: one within ~30 m?    (@turf/distance)
  3. Otherwise: "pick your spot" list (nearest meter + nearest lots, 5 in total)
        ▼
Result: which app(s) work here, with links to open them
  → "This is wrong / not listed" → pre-filled Google Form
```

- **Lots are checked before meters** on purpose. Beach and park lots (e.g. Spanish Banks) often sit within 30 m of city street meters; checking meters first would show the wrong apps. Keep this order in the matcher and its tests.
- **Accuracy thresholds** are starting guesses, to be tuned with real use.
- **Reports** go to a Google Form, with results in a Google Sheet. A rounded (~100 m) location is included only if the reporter opts in.
- **Analytics** are Vercel page views only, so taps through to a parking app aren't counted yet.

## Develop

Requires Node 24+.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit tests (Vitest)
npm run lint
npm run typecheck
npm run build
```
