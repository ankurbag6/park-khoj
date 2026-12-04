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

The app is one page, prerendered as static HTML at build time, plus static data files. There is no server, database or API at runtime: matching runs in the browser.

```
src/app/
  layout.tsx        Root HTML shell: metadata, theme colour, lang="en-CA", Vercel <Analytics />
  page.tsx          Home page (/): reads the city's data files, merges the lots, renders <Finder />
  page.module.css   Styles for the home page
  globals.css       Shared design tokens (colours, spacing, fonts)
  manifest.ts       Web app manifest (/manifest.webmanifest) for add-to-home-screen
  icon.svg, apple-icon.png   App icons, served by Next.js automatically
src/components/Finder/   Everything on the main screen ("use client")
  Finder.tsx        Wiring: location + meters → lookup() → finding / problem / results
  Results.tsx       Accuracy line, then the match and/or the "pick your spot" list
  MatchCard.tsx     The match (lot, meter or none), and the "Not mapped yet" block
  SpotList.tsx      "Pick your spot" list; each row opens to its apps
  ProviderCard.tsx  One app: name, zone or pay code, buttons showing the real domain
  ReportLink.tsx    "Something wrong or missing?" link, rough location only if ticked
  useMeters.ts      Fetches /data/<city>/meters.geojson
  display.ts        Wording and "what to show" rules (no React)
src/lib/
  types.ts          Shared types
  lots.ts           Merges OSM lots, overrides and operator defaults (order of trust)
  match.ts          lookup(): lots → meters → unknown lots → none, plus the nearby list
  report.ts         Pre-filled Google Form link (placeholder until the form exists)
  useLocation.ts    Watches the browser's location
src/data/           cities.json, providers.json, operators.json, <city>/ lot files
public/data/<city>/ meters.geojson, fetched at runtime
scripts/            build-meters.mjs, build-lots.mjs (rerun to refresh the data)
```

**Routing.** The App Router uses the folders under `src/app/` as routes; there is no router config file. A folder becomes a URL segment, and it is a route only once it has a `page.tsx` (for example `src/app/about/page.tsx` → `/about`, `src/app/spot/[id]/page.tsx` → `/spot/123`). `layout.tsx` wraps every page beneath it. For navigation, use `<Link>` from `next/link`, or `useRouter()` from `next/navigation` in `"use client"` components.

**Config.** `next.config.ts` turns on `cacheComponents` and `partialPrefetching`. The home page only does module imports and synchronous file reads, so it is prerendered at build time. This Next.js version differs from older releases, so check `node_modules/next/dist/docs/` before relying on older patterns.

**Tests.** Vitest runs `src/**/*.test.ts`. The `@/` import alias points to `src/`.

### Data

All data ships as static files in the repo, built by scripts. The code is city-agnostic: city settings live in `src/data/cities.json`, and each city's data in its own folder. Details are in [docs/data-design.md](docs/data-design.md).

| File | Holds | Source |
|---|---|---|
| `src/data/cities.json` | Each city's map box, Wikidata id, meter data URL and field names, credit line | Hand-entered |
| `public/data/<city>/meters.geojson` | Street meters with their pay code (fetched at runtime) | City open data, via `node scripts/build-meters.mjs <city>` |
| `src/data/<city>/lots.osm.geojson` | Parking lot outlines, operator, lot number, app tags | OpenStreetMap, via `node scripts/build-lots.mjs <city>` |
| `src/data/<city>/lots-overrides.json` | Hand-checked lots: accepted apps and zone codes from the signs | Hand-entered |
| `src/data/operators.json` | Operator → default apps (City of Vancouver, EasyPark, Impark, Indigo…) | Curated, from OSM tags where possible |
| `src/data/providers.json` | App names, domains, links | Each provider's site |

**A lot's apps** come from the most trusted source available: a hand-checked override, then OSM `payment:*` tags, then the operator's default apps, otherwise unknown. The screen shows which one the answer came from.

**Credits:** the app shows "© OpenStreetMap contributors" (ODbL) and the city's credit line from `cities.json` ("Contains information licensed under the Open Government Licence – Vancouver").

### V1 flow

Location matching runs entirely in the browser:

```
Browser GPS (navigator.geolocation) → position + accuracy
        ▼
lookup() in src/lib/match.ts (Turf.js)
  1. Inside a lot with known apps?        (@turf/boolean-point-in-polygon)
  2. A street meter within 30 m?          (@turf/distance)
  3. Inside a lot with unknown apps?
  4. Otherwise: none
  + "pick your spot" list: nearest meter + nearest lots with known apps, 5 in total, within 1 km
        ▼
Accuracy decides what's shown
  ≤ 50 m              → the match
  50–150 m            → the match as a best guess + "Not sure? Pick your spot"
  > 150 m             → the list only
  denied / no fix     → message + "Try again"
  nothing within 1 km → "Not mapped yet"
        ▼
Which app(s) work here, with buttons that show the real domain
  → "Something wrong or missing?" → pre-filled Google Form
```

- **Lots are checked before meters** on purpose. Beach and park lots (e.g. Spanish Banks) often sit within 30 m of city street meters; checking meters first would show the wrong apps. A lot whose apps are unknown only wins when no meter is within 30 m.
- **Accuracy thresholds** are starting guesses, to be tuned with real use.
- **Reports** go to a Google Form, with results in a Google Sheet. A rounded (~100 m) location is included only if the reporter opts in. The link stays hidden until the form exists.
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
