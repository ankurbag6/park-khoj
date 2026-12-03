# ParkKhoj V1 — Implementation plan

Built from the [V1 PRD](https://docs.google.com/document/d/1naXbPwoxbrUsCUWq51RaBsfcqXiVsLIfTRTtQ3zjLPQ/edit). Tick items off as they land.

## Decisions

| Topic | Decision | Note |
|---|---|---|
| Stack | Next.js (normal mode, not static export), React, TypeScript, CSS Modules, Turf.js, Vercel | Server features stay available for V2+ |
| Match order | Lots → street meters → fallback list | Differs from PRD; lots sit near meters, and the outline is more specific |
| Location accuracy | ≤50 m: show match · 50–150 m: match + "Pick your spot" list · >150 m or denied: list only | Starting guesses, tune with real use |
| "This is wrong" reports | Pre-filled Google Form → Google Sheet | Rough (~100 m) location only if the reporter ticks a box |
| Analytics | Vercel Web Analytics, page views only | Handoff rate and detection accuracy can't be measured until tap events are added |
| Naming | **ParkKhoj** in anything users see; **park-khoj** for repo, package, folder | |

## Steps

### 1. Setup — ✅ done
- [x] Next.js 16.5 + React + TypeScript + CSS Modules
- [x] Turf.js, Vercel Analytics, Vitest
- [x] App manifest and icons (installable on phones)
- [x] Placeholder home page
- [x] Build, typecheck, lint and tests pass

### 2. Meter data
- [ ] Script that downloads City of Vancouver parking meter open data
- [ ] Keep only location + pay code / zone; write `meters.geojson`
- [ ] Answer PRD open question: does the data include the 5-digit pay code?
- [ ] Script can be rerun when the city updates its data

### 3. Matching logic and tests
- [ ] One function: location + accuracy → lot match, meter match (≤30 m) or fallback (nearest 5 spots)
- [ ] Apply the accuracy rules above
- [ ] Tests: inside a lot, near a meter, lot next to meters, far from everything

### 4. Data files
- [ ] `providers.json`: app name, web checkout link, app link, App Store / Google Play links
- [ ] `lots.geojson`: 3 starter lots (Stanley Park, Spanish Banks, Queen Elizabeth Park) with operator, accepted apps, zone code, date checked
- [ ] Remaining 20–30 lots, mapped from signs

### 5. Screens
- [ ] Finding you: location permission + accuracy shown
- [ ] Results: card per app with name, zone code, buttons (web checkout / open app / get app); show the provider's real domain before leaving
- [ ] Fallback: nearest spots + "Not mapped yet" note
- [ ] Report link to the Google Form

### 6. Launch
- [ ] Deploy to Vercel, enable Web Analytics
- [ ] Test on a real phone over https at real Vancouver spots
- [ ] Page open to answer under 5 seconds on mobile

### 7. Upkeep
- [ ] Weekly GitHub Action that checks every provider link

## Needed from the owner
- [ ] **Before step 4:** lot outlines, operators and accepted apps, checked against signs
- [ ] **Before step 5:** create the Google Form
- [ ] **Before step 6:** buy domains (parkkhoj.ca, parkkhoj.com), connect to Vercel; search CIPO for "ParkKhoj"
