# ParkKhoj V1: data design

How ParkKhoj stores parking data, how it is loaded and merged in the browser, and the TypeScript types the code uses. Decisions behind it are in [PLAN.md](../PLAN.md).

## 1. Data flow

![alt text](image.png)
There are two layers:

- **Stored files** are plain JSON or GeoJSON that people can edit and review. The GeoJSON files open in [geojson.io](https://geojson.io) to view on a map.
- **Runtime types** are what the code works with after loading and merging.

No database and no live API calls. A weekly GitHub Action reruns both build scripts and commits any changes.

## 2. Sources

| Source | What we use | Notes |
|---|---|---|
| City of Vancouver open data, "Parking meters" | `meter_id`, `mobile_payment_number` (5-digit pay code), `service_status`, point location | 3,521 meters (Nov 2026). Every meter has a pay code. Licence: Open Government Licence – Vancouver |
| OpenStreetMap (Overpass API) | Parking lot outlines, `name`, `operator`, `ref` (lot number), `fee`, `access`, `payment:<app>` tags | Vancouver, BC selected by Wikidata Q24639, not by name (the name also matches Vancouver, Washington). Licence: ODbL |
| Hand-checked | Accepted apps, zone codes and operator for specific lots, read from signs | Recorded with the date checked |
| Provider websites | App names, web checkout links, app store links | Checked weekly by the link-check Action |

## 3. Stored files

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
- **City of Vancouver is an operator** with `defaultApps: ["paybyphone", "hotspot"]`. Street meters use these defaults, so the rule "every city meter takes PayByPhone and HotSpot" is kept in one place.

### `src/data/lots.osm.geojson`

Written by `scripts/build-lots.mjs`. Do not edit by hand; the next run overwrites it.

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
    "apps": ["honk", "zipby"]
  }
}
```

- The script keeps lots that are paid, or have an operator, or have app tags. It drops `access=private` and `access=customers`.
- `operator` is the raw OSM text. It is matched to `operators.json` at load time, not in the script.
- `apps` is converted from `payment:<osmKey>=yes` tags into provider ids. Card and cash tags are ignored.

### `src/data/lots-overrides.json`

Hand-checked lots. These are trusted over anything from OSM.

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

### `public/data/meters.geojson`

Written by `scripts/build-meters.mjs`. In-service meters only.

```json
{
  "type": "Feature",
  "id": "LB2118",
  "geometry": { "type": "Point", "coordinates": [-123.154416, 49.248446] },
  "properties": { "code": "50953" }
}
```

- Only the meter id, position (6 decimals, about 0.1 m) and pay code are kept. Rates and time limits are dropped because prices are out of scope for V1.
- It lives in `public/` and is fetched when the page needs it, so its thousands of points are not bundled into the page's JavaScript.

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

## 5. How entries link together

```
Operator ──defaultApps──▶ Provider
   ▲                        ▲
   │operatorId              │providerId (with an optional zone per app)
  Lot ──apps────────────────┘
   ▲
   │osmId (an override corrects an OSM lot)
LotOverride

Meter ──(City of Vancouver operator's defaults; zone = meter.code)──▶ Provider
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

`match(position, accuracyM, lots, meters)` returns a `Lookup`:

1. **Lots first:** is the position inside a lot's outline?
2. **Then meters:** is the nearest in-service meter within 30 m? If so, use the City of Vancouver operator's apps, with the meter's pay code as the zone.
3. **Otherwise:** `match.kind = "none"`.

The accuracy level decides what the screen shows:

| Accuracy | Shown |
|---|---|
| `good` (≤50 m) | The match |
| `fuzzy` (50–150 m) | The match as a best guess, plus "Not sure? Pick your spot" |
| `poor` (>150 m) or location denied | The "pick your spot" list only |

**`nearby` list (proposed, to confirm):** the nearest meter as one entry (with its pay code), plus the nearest lots, 5 entries in total. This stops the list from filling up with meters on one block downtown.

## 8. Attribution

Both lines appear in the screen footer:

- "© OpenStreetMap contributors" (ODbL)
- "Contains information licensed under the Open Government Licence – Vancouver"

## 9. Open questions

- **`nearby` list:** confirm the proposal in section 7.
- **`appUrl` and `webUrlWithZone`:** left empty until each provider's links are confirmed. Until then, buttons open the app store page or the plain checkout page.
- **EasyPark lot numbers:** check whether an EasyPark lot's OSM `ref` matches the location number used in the apps.
