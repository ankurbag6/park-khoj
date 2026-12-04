<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- Project rules below are maintained by hand. `next dev` only rewrites the marked blocks above. -->

## ParkKhoj project rules

ParkKhoj is a web app that shows which parking app works where the user is standing in Vancouver. Read these first:

- [PLAN.md](PLAN.md): decisions, build steps and progress. Tick items off as they land.
- [docs/data-design.md](docs/data-design.md): data files, runtime types, merging and matching rules.
- [README.md](README.md): stack, architecture and commands.

### How to work

1. **One file per step.** A source file and its unit test count as one step. Don't write several files in one turn unless the owner asks.
2. **Check before moving on.** Before a file, say what it will do. After it, show the key parts and wait for the owner's OK before the next step.
3. **Test every step.** Run `npm test`, `npm run typecheck` and `npm run lint` and report the real output. For anything visible, run `npm run dev` and tell the owner exactly what to try (DevTools location overrides, phone).
4. **Follow PLAN.md's step order.** If a step needs to change, update PLAN.md first, as its own step.
5. **Don't commit or push** unless the owner asks.

### Product rules

- **Naming:** "ParkKhoj" in anything users see. "park-khoj" for the repo, package and folders. Never show "Park-Khoj".
- **Match order:** lots (inside the outline) → street meters (within 30 m) → "pick your spot" list. A lot with unknown apps only wins when no meter is within 30 m. This differs from the PRD on purpose: beach and park lots sit near city meters. Don't change it back.
- **Lot apps, order of trust:** hand-checked override → OSM `payment:*` tags → operator defaults → operator name only. Show the user where the answer came from.
- **Accuracy:** ≤50 m show the match; 50–150 m show the match plus "pick your spot"; >150 m or denied, list only.
- **"Pick your spot" list:** nearest meter as one entry, plus the nearest lots, 5 in total.
- **No backend in V1.** Data ships as static files built by scripts in `scripts/`. No live calls to the City, OSM or providers from the browser. The user's location never leaves the browser, except a ~100 m rounded location in a report when the user opts in.
- **Analytics:** Vercel page views only. Don't add Plausible, custom events or other trackers unless the owner asks.
- **Cities:** keep code city-agnostic. Anything city-specific (URLs, field names, map box, Wikidata id, credit line) goes in `src/data/cities.json`, never in code. V1 ships Vancouver only.
- **Data sources:** city open data and OpenStreetMap only. Don't add Google Places or commercial parking APIs (Parkopedia, SpotHero, ParkMobile partner APIs).
- **Credits:** keep "© OpenStreetMap contributors" and the city's credit line from `cities.json` visible in the app.
- **Provider links:** only add a deep link or zone-specific checkout link after confirming it works on the provider's site. Show the provider's real domain before the user leaves ParkKhoj.

### Data gotchas

- In Overpass queries, `area["name"="Vancouver"]` matches Vancouver, Washington. Select Vancouver, BC by Wikidata `Q24639` or a map box.
- Overpass servers often time out. Retry with backoff and fall back to mirrors.
- `src/data/<city>/lots.osm.geojson` and `public/data/<city>/meters.geojson` are generated. Don't edit them by hand; fix the script, change `src/data/cities.json`, or add an entry to `src/data/<city>/lots-overrides.json`.
