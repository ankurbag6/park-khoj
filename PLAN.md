# ParkKhoj V1 — Implementation plan

Built from the [V1 PRD](https://docs.google.com/document/d/1naXbPwoxbrUsCUWq51RaBsfcqXiVsLIfTRTtQ3zjLPQ/edit). Data files, types and merging rules: [docs/data-design.md](docs/data-design.md). Tick items off as they land.

## Decisions

| Topic | Decision | Note |
|---|---|---|
| Stack | Next.js (normal mode, not static export), React, TypeScript, CSS Modules, Turf.js, Vercel | Server features stay available for V2+ |
| Match order | Lots → street meters → fallback list. A lot with unknown apps only wins when no meter is within 30 m | Differs from PRD; lots sit near meters, and the outline is more specific. Most OSM lots have no app info, so a known meter beats an unknown lot |
| Location accuracy | ≤50 m: show match · 50–150 m: match + "Pick your spot" list · >150 m or denied: list only | Starting guesses, tune with real use |
| "This is wrong" reports | Pre-filled Google Form → Google Sheet | Rough (~100 m) location only if the reporter ticks a box |
| Analytics | Vercel Web Analytics, page views only | Handoff rate and detection accuracy can't be measured until tap events are added |
| Naming | **ParkKhoj** in anything users see; **park-khoj** for repo, package, folder | |
| Cities | Code is city-agnostic. City settings live in `src/data/cities.json`; each city's data sits in its own folder (`src/data/<city>/`, `public/data/<city>/`). Shared files (`providers.json`, `operators.json`) stay in `src/data/`. V1 ships one city: Vancouver | Adding a city = a `cities.json` entry, a meter operator and its own `lots-overrides.json`; no script changes |
| Meter data | Snapshot of the city's open data, built by `scripts/build-meters.mjs <city>` and refreshed by a weekly GitHub Action. Stored in `public/data/<city>/meters.geojson` and loaded at runtime | No live calls to the City; the user's location never leaves the browser |
| Meters kept | "In Service" and "Out of Service" meters are kept; only "Removed" are dropped (`keepStatuses` in `cities.json`) | A broken machine's pay code can still work in the apps, which is when people need them most |
| Lot data | OpenStreetMap import (paid, operator-tagged or app-tagged lots; private and customer-only lots dropped) | OSM check (Dec 2026): ~2,272 parking features, 114 with an operator, only ~14 lots with app tags. Good for outlines, weak for apps |
| Lot apps: order of trust | 1. Hand-checked override (with date checked) → 2. OSM `payment:*` tags → 3. Operator defaults (`operators.json`) → 4. Operator name only + report link | The screen shows where the answer came from, e.g. "checked Dec 2026" or "based on the operator" |
| Data credits | Show "© OpenStreetMap contributors" and the city's own credit line from `cities.json` (Vancouver: "Contains information licensed under the Open Government Licence – Vancouver") in the app | Required by the OSM (ODbL) and City data licences |
| "Pick your spot" list | Nearest meter as one entry (with its pay code) plus the nearest lots with known apps, 5 entries in total, within 1 km | Stops the list filling up with meters on one block downtown, where neighbouring meters share one pay code. Lots with unknown apps are left out of the list (they still match when you're inside one), because rows of "Parking lot / apps not known" don't help anyone pick an app |

## Steps

### 1. Setup — ✅ done
- [x] Next.js 16.5 + React + TypeScript + CSS Modules
- [x] Turf.js, Vercel Analytics, Vitest
- [x] App manifest and icons (installable on phones)
- [x] Placeholder home page
- [x] Build, typecheck, lint and tests pass

### 2. Data scripts
- [x] Data design written ([docs/data-design.md](docs/data-design.md))
- [x] Shared types for providers, operators, lots, meters and match results (`src/lib/types.ts`)
- [x] City settings in `src/data/cities.json`, with a test
- [x] `scripts/build-meters.mjs <city>`: download the city's parking meter open data, keep id, position and pay code, write `public/data/<city>/meters.geojson`. Vancouver: 3,486 meters kept, 46 KB compressed
- [x] Answer PRD open question: does the data include the 5-digit pay code? **Yes:** every meter has `mobile_payment_number` (3,521 meters, Nov 2026). One code covers a block
- [x] `scripts/build-lots.mjs <city>`: import OSM parking lots for the city (Wikidata id from `cities.json`) into `src/data/<city>/lots.osm.geojson`, keeping outline, operator, lot number (`ref`) and `payment:*` tags. Vancouver (Dec 2026): 214 lots kept of 3,160 (59 with an operator, 20 with app tags, 42 with a lot number), 24 KB compressed. Spanish Banks Central and Third Beach are in, with no operator. If the city-boundary query fails on every server, the script falls back to the map box, which also picks up UBC and some lots just outside the city
- [x] Both scripts can be rerun when the source data changes (sorted output, one feature per line, so Git diffs show only real changes)

### 3. Matching logic and tests — ✅ done
- [x] `src/lib/lots.ts` + test: merge OSM lots, overrides and operator defaults by the order of trust above. Tests: override > OSM > operator, operator aliases, overrides with no OSM lot, unknown operators
- [x] `src/lib/match.ts` + test: location + accuracy → lot match, meter match (≤30 m) or none, plus the "pick your spot" list as decided above (spots within 1 km only). Tests: inside a lot, near a meter, lot next to meters, unknown lot next to a meter (meter wins), far from everything, accuracy edges at 50 and 150 m

### 4. Data files
- [x] `providers.json` + test: 8 apps with name, domain (each checked to load) and home page; `osmKey` for the 5 apps tagged in OSM. App Store / Google Play links, app links and zone checkout links still to add
- [x] `operators.json` + test: City of Vancouver, EasyPark, Impark, Indigo, Platinum Parking, UBC Parking. Defaults taken from OSM tags where possible; Indigo, Platinum and UBC are guesses or unknown
- [x] `vancouver/lots-overrides.json` + test: 3 starter lots (Spanish Banks Central, Third Beach in Stanley Park, Queen Elizabeth Park), linked to their OSM lots, drafted from public info as PayByPhone, `verified: false`. No zone codes or date checked yet: each has a note saying what to check on the sign
- [x] Store links (App Store / Google Play) for each provider, each checked to open the right app (Dec 2026). ZipBy has no Google Play link yet: its listing couldn't be found
- [ ] More hand-checked lots over time, starting with EasyPark park and beach lots

### 5. Screens — ✅ done (report link waits for the Google Form)
- [x] Finding you: location permission + accuracy shown; problem messages + "Try again"
- [x] Results: card per app with name, zone code, buttons (web checkout / open app / get app); show the provider's real domain before leaving
- [x] Fallback: nearest spots + "Not mapped yet" note
- [x] Report link to the Google Form (hidden until the real form is set in `src/lib/report.ts`)
- [x] Data credit lines (OSM, plus the city's line from `cities.json`)
- [x] Checked by the owner in Chrome with DevTools location overrides (Dec 2026). Code lives in `src/components/Finder/`

### 6. Launch
- [x] Deploy to Vercel (Dec 2026). The repo had to be converted from SHA-256 to SHA-1 git hashes first: Vercel can't clone SHA-256 repos
- [x] Enable Web Analytics in the Vercel project and see the first page view (Dec 2026: page views showing for `/`)
- [ ] Test on a real phone over https at real Vancouver spots
- [ ] Page open to answer under 5 seconds on mobile

### 7. Upkeep
- [ ] Weekly GitHub Action that checks every provider link
- [ ] Same Action reruns the meter and lot scripts for every city in `cities.json` and commits any changes

## Needed from the owner
- [ ] **After step 4:** check the 3 draft lots (apps, location number per app) and the operator defaults (especially Indigo, Platinum, UBC) against real signs, and confirm whether an EasyPark lot's OSM `ref` is the lot number you type into the apps
- [ ] **Before step 5:** create the Google Form
- [ ] **Before step 6:** buy domains (parkkhoj.ca, parkkhoj.com), connect to Vercel; search CIPO for "ParkKhoj"
