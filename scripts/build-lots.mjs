#!/usr/bin/env node
/**
 * Builds src/data/<city>/lots.osm.geojson from OpenStreetMap parking lots.
 * The city's Wikidata id and map box come from src/data/cities.json.
 * See docs/data-design.md.
 *
 * Keeps lots that are paid, have an operator, or have parking-app tags.
 * Drops private and customer-only lots, free lots, and on-street parking
 * (street_side, lane), which the city's meters already cover.
 *
 * App tags are kept as raw OSM names (e.g. "honkmobile"); the app's merge step
 * converts them to provider ids using each provider's osmKey.
 *
 * Run: node scripts/build-lots.mjs <city-id>     e.g. node scripts/build-lots.mjs vancouver
 * Data licence: © OpenStreetMap contributors, ODbL.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CITIES_FILE = join(ROOT, "src", "data", "cities.json");

const SERVERS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const REQUEST_TIMEOUT_MS = 200_000;
const RETRY_WAIT_MS = 10_000;

/** payment:* keys that are cards or cash, not parking apps. */
const NOT_APPS = new Set([
  "cash", "coins", "notes", "cheque", "credit_cards", "debit_cards", "cards", "contactless",
  "visa", "visa_debit", "visa_electron", "mastercard", "maestro", "american_express",
  "discover_card", "diners_club", "jcb", "unionpay", "interac", "apple_pay", "google_pay",
  "app", "account_cards",
]);
const DROP_ACCESS = new Set(["private", "customers", "no", "permit"]);
const DROP_PARKING = new Set(["street_side", "lane", "on_kerb", "half_on_kerb", "carports", "garage_boxes"]);

const round6 = (n) => Math.round(n * 1e6) / 1e6;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadCity(cityId) {
  const cities = JSON.parse(await readFile(CITIES_FILE, "utf-8"));
  const known = Object.keys(cities).join(", ");
  if (!cityId) throw new Error(`Give a city id. Known cities: ${known}`);
  const city = cities[cityId];
  if (!city) throw new Error(`Unknown city "${cityId}". Known cities: ${known}`);
  if (!city.osm?.wikidata) throw new Error(`City "${cityId}" has no osm.wikidata in cities.json`);
  return city;
}

function buildQueries(city) {
  const [west, south, east, north] = city.bounds;
  return [
    {
      label: `city boundary (Wikidata ${city.osm.wikidata})`,
      query: `[out:json][timeout:180];
area["wikidata"="${city.osm.wikidata}"]->.city;
nwr["amenity"="parking"](area.city);
out geom;`,
    },
    {
      label: "map box from cities.json (may include neighbouring towns)",
      query: `[out:json][timeout:180][bbox:${south},${west},${north},${east}];
nwr["amenity"="parking"];
out geom;`,
    },
  ];
}

async function runQuery(query) {
  const errors = [];
  for (const server of SERVERS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetch(server, {
          method: "POST",
          headers: {
            "User-Agent": "park-khoj-data-script",
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        const body = await res.json();
        if (!Array.isArray(body.elements)) throw new Error("no elements in response");
        if (body.remark && /error|timed out/i.test(body.remark)) throw new Error(body.remark);
        return { elements: body.elements, server };
      } catch (err) {
        const msg = `${new URL(server).host} attempt ${attempt}: ${err.message}`;
        console.warn(`  ${msg}`);
        errors.push(msg);
        await sleep(RETRY_WAIT_MS * attempt);
      }
    }
  }
  throw new Error(`All Overpass servers failed:\n  ${errors.join("\n  ")}`);
}

/** Turns an Overpass geometry list into a [lng, lat] ring. */
const toCoords = (geometry) => geometry.map((p) => [round6(p.lon), round6(p.lat)]);

const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];

function closeRing(ring) {
  return samePoint(ring[0], ring[ring.length - 1]) ? ring : [...ring, ring[0]];
}

/** Joins way segments end to end into closed rings. Returns null if they don't close. */
function joinRings(segments) {
  const pending = segments.map((s) => [...s]);
  const rings = [];
  while (pending.length) {
    let ring = pending.shift();
    let grew = true;
    while (!samePoint(ring[0], ring[ring.length - 1]) && grew) {
      grew = false;
      for (let i = 0; i < pending.length; i++) {
        const seg = pending[i];
        const end = ring[ring.length - 1];
        if (samePoint(end, seg[0])) ring = [...ring, ...seg.slice(1)];
        else if (samePoint(end, seg[seg.length - 1])) ring = [...ring, ...seg.slice(0, -1).reverse()];
        else continue;
        pending.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (!samePoint(ring[0], ring[ring.length - 1]) || ring.length < 4) return null;
    rings.push(ring);
  }
  return rings;
}

/** Builds a GeoJSON Polygon or MultiPolygon for a way or multipolygon relation. */
function toGeometry(el) {
  if (el.type === "way") {
    if (!el.geometry || el.geometry.length < 3) return null;
    const ring = closeRing(toCoords(el.geometry));
    return ring.length >= 4 ? { type: "Polygon", coordinates: [ring] } : null;
  }
  if (el.type === "relation" && el.tags?.type === "multipolygon") {
    const members = (el.members ?? []).filter((m) => m.type === "way" && m.geometry);
    const outers = joinRings(members.filter((m) => m.role !== "inner").map((m) => toCoords(m.geometry)));
    const inners = joinRings(members.filter((m) => m.role === "inner").map((m) => toCoords(m.geometry))) ?? [];
    if (!outers || outers.length === 0) return null;
    // Holes are rare in parking lots; attach them all to the first outer ring.
    if (outers.length === 1) return { type: "Polygon", coordinates: [outers[0], ...inners] };
    return {
      type: "MultiPolygon",
      coordinates: outers.map((o, i) => (i === 0 ? [o, ...inners] : [o])),
    };
  }
  return null;
}

function appTags(tags) {
  return Object.entries(tags)
    .filter(([k, v]) => k.startsWith("payment:") && v === "yes")
    .map(([k]) => k.slice("payment:".length))
    .filter((name) => !NOT_APPS.has(name))
    .sort();
}

function toFeatures(elements) {
  const skipped = {
    pointOnly: 0, noOutline: 0, privateOrCustomers: 0, onStreet: 0, free: 0, nothingUseful: 0,
  };
  const features = [];

  for (const el of elements) {
    const tags = el.tags ?? {};
    if (el.type === "node") { skipped.pointOnly++; continue; }
    if (DROP_ACCESS.has(tags.access)) { skipped.privateOrCustomers++; continue; }
    if (DROP_PARKING.has(tags.parking)) { skipped.onStreet++; continue; }
    if (tags.fee === "no") { skipped.free++; continue; }

    const apps = appTags(tags);
    if (tags.fee !== "yes" && !tags.operator && apps.length === 0) { skipped.nothingUseful++; continue; }

    const geometry = toGeometry(el);
    if (!geometry) { skipped.noOutline++; continue; }

    const properties = {};
    for (const key of ["name", "operator", "ref", "fee", "access", "parking"]) {
      if (tags[key]) properties[key] = tags[key];
    }
    if (apps.length) properties.apps = apps;

    features.push({ type: "Feature", id: `${el.type}/${el.id}`, geometry, properties });
  }

  features.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { features, skipped };
}

/** One feature per line: valid GeoJSON with readable diffs. */
function serialize(features) {
  const lines = features.map((f) => "  " + JSON.stringify(f));
  return `{"type":"FeatureCollection","features":[\n${lines.join(",\n")}\n]}\n`;
}

async function main() {
  const cityId = process.argv[2];
  const city = await loadCity(cityId);
  const outFile = join(ROOT, "src", "data", cityId, "lots.osm.geojson");

  let result;
  let usedLabel;
  for (const { label, query } of buildQueries(city)) {
    console.log(`Querying OpenStreetMap parking for ${city.name} by ${label}…`);
    try {
      result = await runQuery(query);
      usedLabel = label;
      break;
    } catch (err) {
      console.warn(err.message);
    }
  }
  if (!result) throw new Error("Could not get data from OpenStreetMap; try again later");

  const { features, skipped } = toFeatures(result.elements);
  if (features.length === 0) throw new Error("No lots kept; refusing to write an empty file");

  const text = serialize(features);
  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, text, "utf-8");

  const count = (fn) => features.filter(fn).length;
  const operators = {};
  for (const f of features) {
    const op = f.properties.operator;
    if (op) operators[op] = (operators[op] ?? 0) + 1;
  }
  const topOperators = Object.entries(operators).sort((a, b) => b[1] - a[1]).slice(0, 10);

  console.log(`Source:     ${new URL(result.server).host}, by ${usedLabel}`);
  console.log(`Downloaded: ${result.elements.length} parking features`);
  console.log(`Skipped:    ${JSON.stringify(skipped)}`);
  console.log(`Kept:       ${features.length} lots`);
  console.log(`  with operator:  ${count((f) => f.properties.operator)}`);
  console.log(`  with app tags:  ${count((f) => f.properties.apps)}`);
  console.log(`  with lot no.:   ${count((f) => f.properties.ref)}`);
  console.log(`  with a name:    ${count((f) => f.properties.name)}`);
  console.log(`  multipolygons:  ${count((f) => f.geometry.type === "MultiPolygon")}`);
  console.log(`Top operators: ${topOperators.map(([o, n]) => `${o} ${n}`).join(", ")}`);
  console.log(`Wrote:      ${outFile} (${(Buffer.byteLength(text) / 1024).toFixed(0)} KB)`);
  console.log("Credit:     © OpenStreetMap contributors (ODbL)");
}

main().catch((err) => {
  console.error(`build-lots failed: ${err.message}`);
  process.exit(1);
});
