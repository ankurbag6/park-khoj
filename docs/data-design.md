# ParkKhoj V1: data design

How ParkKhoj stores parking data, how it is loaded and merged in the browser, and the TypeScript types the code uses. Decisions behind it are in [PLAN.md](../PLAN.md).

**Cities.** Nothing in the code is tied to one city. Each city's settings live in `src/data/cities.json`, and each city's data lives in its own folder named by its city id (e.g. `vancouver`). V1 has one city, Vancouver. Files shared by all cities (`providers.json`, `operators.json`) sit directly in `src/data/`.

```
src/data/
  cities.json              City settings (shared)
  providers.json           Parking apps (shared)
  operators.json           Operators and their default apps (shared)
  vancouver/
    lots.osm.geojson       Generated from OpenStreetMap
    lots-overrides.json    Hand-checked lots
public/data/
  vancouver/
    meters.geojson         Generated from the City's open data
```

## 1. Data flow

![alt text](image.png)
There are two layers:

- **Stored files** are plain JSON or GeoJSON that people can edit and review. The GeoJSON files open in [geojson.io](https://geojson.io) to view on a map.
- **Runtime types** are what the code works with after loading and merging.

No database and no live API calls. A weekly GitHub Action reruns both build scripts for each city and commits any changes. Both scripts take the city id as an argument, e.g. `node scripts/build-meters.mjs vancouver`.

The diagram above still shows the older paths without a city folder; the folder layout at the top of this page is current.

## 2. Sources

| Source | What we use | Notes |
|---|---|---|
| City open data (Vancouver: "Parking meters") | Meter id, pay code, status, point location. Vancouver's fields: `meter_id`, `mobile_payment_number`, `service_status`, `geo_point_2d` | Vancouver (Dec 2026): 3,521 meters, 3,486 kept. Every meter has a 5-digit pay code, and one code covers a block, so neighbouring meters share it. Licence: Open Government Licence – Vancouver |
| OpenStreetMap (Overpass API) | Parking lot outlines, `name`, `operator`, `ref` (lot number), `fee`, `access`, `payment:<app>` tags | Each city is selected by its Wikidata id from `cities.json`, not by name (for example, "Vancouver" also matches Vancouver, Washington). Licence: ODbL |
| Hand-checked | Accepted apps, zone codes and operator for specific lots, read from signs | Recorded with the date checked |
| Provider websites | App names, web checkout links, app store links | Checked weekly by the link-check Action |

## 3. Stored files

### `src/data/cities.json`

One entry per city, keyed by city id. The id is a lowercase slug and becomes the city's folder name.

```json
{
  "vancouver": {
    "name": "Vancouver",
    "region": "BC, Canada",
    "bounds": [-123.3, 49.19, -123.0, 49.32],
    "osm": { "wikidata": "Q24639" },
    "meters": {
      "url": "https://opendata.vancouver.ca/…/parking-meters/exports/json?select=…",
      "fields": {
        "id": "meter_id",
        "code": "mobile_payment_number",
        "status": "service_status",
        "point": "geo_point_2d"
      },
      "keepStatuses": ["In Service", "Out of Service"],
      "codeLength": 5,
      "operator": "city-of-vancouver",
      "credit": "Contains information licensed under the Open Government Licence – Vancouver"
    }
  }
}
```

| Field | Meaning |
|---|---|
| `name`, `region` | Shown to users |
| `bounds` | `[west, south, east, north]`. Meters outside it are dropped as bad data; also the fallback map box for the OSM import |
| `osm.wikidata` | Wikidata id used to select the city's boundary in OpenStreetMap |
| `meters.url` | Where the meter data comes from. It must return a JSON array of rows or a GeoJSON FeatureCollection |
| `meters.fields` | Which column holds the meter id, pay code, status and position. The position can be `{lon, lat}`, `{lng, lat}`, `[lng, lat]` or a GeoJSON Point |
| `meters.keepStatuses` | Meter statuses to keep. Vancouver keeps "Out of Service" meters: the machine may be broken, but its pay code can still work in the apps. Only "Removed" meters are dropped |
| `meters.codeLength` | Pay codes are padded with leading zeros to this length |
| `meters.operator` | Operator id in `operators.json` whose default apps apply to street meters |
| `meters.credit` | Licence credit line shown in the app |

Adding a city means adding an entry here, an operator for its meters, and its own `lots-overrides.json`. The scripts don't change.

### `src/data/providers.json`

One entry per parking app.

```json
{
  "id": "paybyphone",
  "name": "PayByPhone",
  "domain": "paybyphone.com",
  "webUrl": "https://…",
  "webUrlWithZone": "https://…{zone}…",
  "appUrl": "…",
  "ios": "https://apps.apple.com/…",
  "android": "https://play.google.com/…",
  "osmKey": "paybyphone"
}
```

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Stable slug used everywhere else |
| `name` | yes | Shown to users |
| `domain` | yes | Shown before the user leaves ParkKhoj, so they can see where they're going |
| `webUrl` | no | Web or guest checkout page |
| `webUrlWithZone` | no | Checkout link that opens at a zone; `{zone}` is replaced. Only set once confirmed to work |
| `appUrl` | no | Link that opens the installed app. Only set once confirmed to work |
| `ios`, `android` | no | App Store and Google Play pages |
| `osmKey` | no | Name in the OSM tag `payment:<osmKey>`, e.g. Honk is `honkmobile` |

Starting set: PayByPhone, HotSpot, Honk, ParkMobile, ZipBy, hangTag, Indigo Neo, Parkedin.

### `src/data/operators.json`

Who runs a lot, and the apps their lots usually take.

```json
{
  "id": "easypark",
  "name": "EasyPark",
  "aliases": ["Easy Park", "EasyPark?"],
  "defaultApps": ["zipby", "honk", "parkmobile", "paybyphone"]
}
```

- `aliases` covers spelling variations found in OSM. Matching ignores case and extra spaces.
- `defaultApps` are provider ids. They are used only when a lot has no hand-checked entry and no OSM app tags.
- **Each city's meter operator is an operator too.** For Vancouver, `city-of-vancouver` has `defaultApps: ["paybyphone", "hotspot"]`, and `cities.json` points street meters to it. The rule "every city meter takes PayByPhone and HotSpot" is kept in one place.
- This file is shared by all cities, because operators like Impark and Indigo work in many cities.

### `src/data/<city>/lots.osm.geojson`

Written by `scripts/build-lots.mjs <city>`. Do not edit by hand; the next run overwrites it.

```json
{
  "type": "Feature",
  "id": "way/123456",
  "geometry": { "type": "Polygon", "coordinates": [[[-123.21, 49.27], "…"]] },
  "properties": {
    "name": "Spanish Banks Central Parking Lot",
    "operator": "EasyPark",
    "ref": "106",
    "fee": "yes",
    "apps": ["honkmobile", "zipby"]
  }
}
```

- The script keeps lots that are paid, or have an operator, or have app tags. It drops private, customer-only, permit-only and free lots, and on-street parking (`street_side`, `lane`…), which the city's meters already cover.
- It asks OSM for lots inside the city boundary (Wikidata id). If every server fails, it falls back to the map box from `cities.json`, which can include lots just outside the city.
- `operator` is the raw OSM text. It is matched to `operators.json` at load time, not in the script.
- `apps` holds the raw OSM names from `payment:<name>=yes` tags (e.g. `honkmobile`). Card and cash tags are ignored. `src/lib/lots.ts` converts them to provider ids at load time using each provider's `osmKey`; names no provider claims are dropped.

### `src/data/<city>/lots-overrides.json`

Hand-checked lots for one city. These are trusted over anything from OSM.

```json
{
  "id": "spanish-banks-central",
  "osmId": "way/123456",
  "name": "Spanish Banks Central",
  "operator": "easypark",
  "apps": [
    { "app": "zipby", "zone": "1234" },
    { "app": "paybyphone", "zone": "5678" }
  ],
  "verified": false,
  "checked": "2026-12-02",
  "note": "Drafted from public info; check against the sign"
}
```

- **With `osmId`**, the entry corrects that OSM lot and keeps its outline.
- **Without `osmId`**, the entry must include its own `geometry`. This is for lots OSM doesn't have.
- The zone code is **set per app**, because a lot can have a different location number in each app.
- `verified: false` marks drafts that nobody has checked on site yet.

### `public/data/<city>/meters.geojson`

Written by `scripts/build-meters.mjs <city>`. Keeps meters whose status is in the city's `keepStatuses`. One feature per line, sorted by id, so a refresh shows only real changes in Git.

```json
{
  "type": "Feature",
  "id": "LB2118",
  "geometry": { "type": "Point", "coordinates": [-123.154416, 49.248446] },
  "properties": { "code": "50953" }
}
```

- Only the meter id, position (6 decimals, about 0.1 m) and pay code are kept. Rates and time limits are dropped because prices are out of scope for V1.
- It lives in `public/` and is fetched when the page needs it, so its thousands of points are not bundled into the page's JavaScript. Vancouver's file is about 450 KB, or 46 KB compressed.
- The file doesn't record whether a meter is out of service.

## 4. Runtime types (`src/lib/types.ts`)

```ts
type LngLat = [lng: number, lat: number];

type Provider = {
  id: string; name: string; domain: string;
  webUrl?: string; webUrlWithZone?: string; appUrl?: string;
  ios?: string; android?: string; osmKey?: string;
};

type Operator = { id: string; name: string; aliases: string[]; defaultApps: string[] };

type AppAtSpot = { providerId: string; zone?: string };    // as stored
type ResolvedApp = { provider: Provider; zone?: string };  // ready to show

type Lot = {
  id: string;                    // "osm:way/123" or "pk:spanish-banks-central"
  name?: string;
  outline: Polygon | MultiPolygon;
  operatorId?: string;           // matched against operators.json
  operatorName?: string;         // raw OSM text when there is no match
  lotNumber?: string;            // OSM ref
  apps: AppAtSpot[];
  source: "checked" | "osm" | "operator" | "unknown";  // order of trust, best first
  verified: boolean;
  checked?: string;              // ISO date
};

type Meter = { id: string; position: LngLat; code: string };

type AccuracyLevel = "good" | "fuzzy" | "poor";  // ≤50 m, 50–150 m, >150 m

type LocationState =
  | { status: "asking" }
  | { status: "denied" }
  | { status: "unavailable" | "timeout" }
  | { status: "found"; position: LngLat; accuracyM: number };

type Match =
  | { kind: "lot"; lot: Lot; apps: ResolvedApp[] }
  | { kind: "meter"; meter: Meter; distanceM: number; apps: ResolvedApp[] }
  | { kind: "none" };

type Spot = {
  id: string; kind: "lot" | "meter"; name: string;
  distanceM: number; apps: ResolvedApp[];
};

type Lookup = {
  accuracy: AccuracyLevel;
  match: Match;     // shown when accuracy is good or fuzzy
  nearby: Spot[];   // the "pick your spot" list, always worked out
};

type ReportInput = {
  spotId?: string;
  spotName?: string;
  position?: LngLat;  // only if the user opts in, rounded to ~100 m
};
```

`Polygon` and `MultiPolygon` come from the GeoJSON types that Turf.js uses.

A `City` type for `cities.json` will be added when the app first reads that file. Until then, only the build scripts and its test use it.

## 5. How entries link together

```
Operator ──defaultApps──▶ Provider
   ▲                        ▲
   │operatorId              │providerId (with an optional zone per app)
  Lot ──apps────────────────┘
   ▲
   │osmId (an override corrects an OSM lot)
LotOverride

City ──meters.operator──▶ Operator
Meter ──(its city's meter operator's defaults; zone = meter.code)──▶ Provider
```

Tests check that every provider id and operator id referenced in a data file exists.

## 6. Merging lots

At load time, for each OSM lot, and then for each override that has no `osmId`:

1. **A hand-checked override exists** → use its apps, operator and name. `source: "checked"`
2. **OSM has app tags** → use them. `source: "osm"`
3. **The operator matches** `operators.json` by name or alias → use its `defaultApps`. `source: "operator"`
4. **Otherwise** → `apps: []`. `source: "unknown"`. The screen shows the operator name, if any, and the report link.

The screen shows where the answer came from, for example "checked Dec 2026" or "based on the operator".

The merge is a plain function, so it is covered by unit tests.

## 7. Matching

`lookup(position, accuracyM, data)` in `src/lib/match.ts` returns a `Lookup`:

1. **Lots first:** is the position inside a lot's outline whose apps are known (source `checked`, `osm` or `operator`)? If it's inside several, the most trusted wins.
2. **Then meters:** is the nearest meter within 30 m? If so, use the apps of the city's meter operator (`meters.operator` in `cities.json`), with the meter's pay code as the zone.
3. **Then unknown lots:** inside a lot whose apps are unknown? Show it with its name and the report link. A known meter beats an unknown lot because most OSM lots have no app info.
4. **Otherwise:** `match.kind = "none"`.

When location is denied (no position), the result is `poor`, no match and an empty list.

The accuracy level decides what the screen shows:

| Accuracy | Shown |
|---|---|
| `good` (≤50 m) | The match |
| `fuzzy` (50–150 m) | The match as a best guess, plus "Not sure? Pick your spot" |
| `poor` (>150 m) or location denied | The "pick your spot" list only |

**`nearby` list:** the nearest meter as one entry (with its pay code), plus the nearest lots with known apps, 5 entries in total. Lots with unknown apps are left out of the list; they still match when you're inside one. This stops the list from filling up with meters on one block downtown, where neighbouring meters share one pay code anyway. Only spots within 1 km are listed, so someone outside the city gets an empty list ("Not mapped yet") instead of lots 20 km away. A lot's distance is 0 when inside it, otherwise the distance to its nearest corner.

## 8. Attribution

Both lines appear in the screen footer:

- "© OpenStreetMap contributors" (ODbL), for every city
- The city's own credit line from `meters.credit` in `cities.json`. For Vancouver: "Contains information licensed under the Open Government Licence – Vancouver"

## 9. Open questions

- **`appUrl` and `webUrlWithZone`:** left empty until each provider's links are confirmed. Until then, buttons open the app store page or the plain checkout page.
- **EasyPark lot numbers:** check whether an EasyPark lot's OSM `ref` matches the location number used in the apps.
