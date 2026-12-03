# ParkKhoj V1 — Implementation plan

Built from the [V1 PRD](https://docs.google.com/document/d/1naXbPwoxbrUsCUWq51RaBsfcqXiVsLIfTRTtQ3zjLPQ/edit). Data files, types and merging rules: [docs/data-design.md](docs/data-design.md). Tick items off as they land.

## Decisions

| Topic | Decision | Note |
|---|---|---|
| Stack | Next.js (normal mode, not static export), React, TypeScript, CSS Modules, Turf.js, Vercel | Server features stay available for V2+ |
| Match order | Lots → street meters → fallback list | Differs from PRD; lots sit near meters, and the outline is more specific |
| Location accuracy | ≤50 m: show match · 50–150 m: match + "Pick your spot" list · >150 m or denied: list only | Starting guesses, tune with real use |
| "This is wrong" reports | Pre-filled Google Form → Google Sheet | Rough (~100 m) location only if the reporter ticks a box |
| Analytics | Vercel Web Analytics, page views only | Handoff rate and detection accuracy can't be measured until tap events are added |
| Naming | **ParkKhoj** in anything users see; **park-khoj** for repo, package, folder | |
| Meter data | Snapshot of City of Vancouver open data, built by a script and refreshed by a weekly GitHub Action. Stored in `public/data/meters.geojson` and loaded at runtime | No live calls to the City; the user's location never leaves the browser |
| Lot data | OpenStreetMap import (paid, operator-tagged or app-tagged lots; private and customer-only lots dropped) | OSM check (Dec 2026): ~2,272 parking features, 114 with an operator, only ~14 lots with app tags. Good for outlines, weak for apps |
| Lot apps: order of trust | 1. Hand-checked override (with date checked) → 2. OSM `payment:*` tags → 3. Operator defaults (`operators.json`) → 4. Operator name only + report link | The screen shows where the answer came from, e.g. "checked Dec 2026" or "based on the operator" |
| Data credits | Show "© OpenStreetMap contributors" and "Contains information licensed under the Open Government Licence – Vancouver" in the app | Required by the OSM (ODbL) and City data licences |
| "Pick your spot" list | Nearest meter as one entry (with its pay code) plus the nearest lots, 5 entries in total | Stops the list filling up with meters on one block downtown |

## Steps

### 1. Setup — ✅ done
- [x] Next.js 16.5 + React + TypeScript + CSS Modules
- [x] Turf.js, Vercel Analytics, Vitest
- [x] App manifest and icons (installable on phones)
- [x] Placeholder home page
- [x] Build, typecheck, lint and tests pass

### 2. Data scripts
- [x] Data design written ([docs/data-design.md](docs/data-design.md))
- [ ] Shared types for providers, operators, lots, meters and match results (`src/lib/types.ts`)
- [ ] `scripts/build-meters.mjs`: download City of Vancouver parking meter open data, keep only location + pay code / zone, write `public/data/meters.geojson`
- [x] Answer PRD open question: does the data include the 5-digit pay code? **Yes:** every meter has `mobile_payment_number` (3,521 meters, Nov 2026)
- [ ] `scripts/build-lots.mjs`: import OSM parking lots for Vancouver, BC (Wikidata Q24639) into `src/data/lots.osm.geojson`, keeping outline, operator, lot number (`ref`) and `payment:*` tags
- [ ] Both scripts can be rerun when the source data changes

### 3. Matching logic and tests
- [ ] One function: location + accuracy → lot match, meter match (≤30 m) or fallback ("pick your spot" list as decided above)
- [ ] Apply the accuracy rules and the lot-apps order of trust above
- [ ] Tests: inside a lot, near a meter, lot next to meters, far from everything, accuracy edges, override > OSM > operator

### 4. Data files
- [ ] `providers.json`: app name, web checkout link, app link, App Store / Google Play links
- [ ] `operators.json`: operator → default apps (EasyPark, Impark, Indigo, Platinum…)
- [ ] `lots-overrides.json`: 3 starter lots (Stanley Park, Spanish Banks, Queen Elizabeth Park) drafted from public info, marked unverified, with operator, accepted apps, zone code, date checked
- [ ] More hand-checked lots over time, starting with EasyPark park and beach lots

### 5. Screens
- [ ] Finding you: location permission + accuracy shown
- [ ] Results: card per app with name, zone code, buttons (web checkout / open app / get app); show the provider's real domain before leaving
- [ ] Fallback: nearest spots + "Not mapped yet" note
- [ ] Report link to the Google Form
- [ ] Data credit lines (OSM and City of Vancouver)

### 6. Launch
- [ ] Deploy to Vercel, enable Web Analytics
- [ ] Test on a real phone over https at real Vancouver spots
- [ ] Page open to answer under 5 seconds on mobile

### 7. Upkeep
- [ ] Weekly GitHub Action that checks every provider link
- [ ] Same Action reruns the meter and lot scripts and commits any changes

## Needed from the owner
- [ ] **After step 4:** check the 3 draft lots and the operator defaults against real signs, and confirm whether an EasyPark lot's OSM `ref` is the lot number you type into the apps
- [ ] **Before step 5:** create the Google Form
- [ ] **Before step 6:** buy domains (parkkhoj.ca, parkkhoj.com), connect to Vercel; search CIPO for "ParkKhoj"
