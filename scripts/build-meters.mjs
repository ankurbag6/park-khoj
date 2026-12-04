#!/usr/bin/env node
/**
 * Builds public/data/<city>/meters.geojson from a city's parking meter open data.
 * Everything city-specific (source URL, field names, map box, in-service value)
 * comes from src/data/cities.json. See docs/data-design.md.
 *
 * Keeps meters whose status is in the city's keepStatuses, with their id,
 * position and pay code. Out-of-service meters are usually kept: the machine
 * may be broken, but its pay code can still work in the apps.
 * Rates and time limits are dropped.
 *
 * Run: node scripts/build-meters.mjs <city-id>     e.g. node scripts/build-meters.mjs vancouver
 *
 * The source must return either a JSON array of rows or a GeoJSON FeatureCollection.
 * The position field can be {lon, lat}, {lng, lat}, [lng, lat] or a GeoJSON Point.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CITIES_FILE = join(ROOT, "src", "data", "cities.json");

/** 6 decimals is about 0.1 m, plenty for a 30 m match. */
const round6 = (n) => Math.round(n * 1e6) / 1e6;

async function loadCity(cityId) {
  const cities = JSON.parse(await readFile(CITIES_FILE, "utf-8"));
  if (!cityId) {
    throw new Error(`Give a city id. Known cities: ${Object.keys(cities).join(", ")}`);
  }
  const city = cities[cityId];
  if (!city) {
    throw new Error(`Unknown city "${cityId}". Known cities: ${Object.keys(cities).join(", ")}`);
  }
  if (!city.meters) {
    throw new Error(`City "${cityId}" has no meters settings in cities.json`);
  }
  return city;
}

async function download(url) {
  const res = await fetch(url, { headers: { "User-Agent": "park-khoj-data-script" } });
  if (!res.ok) {
    throw new Error(`Meter data source returned ${res.status} ${res.statusText}`);
  }
  const body = await res.json();
  if (Array.isArray(body)) return body;
  if (body?.type === "FeatureCollection" && Array.isArray(body.features)) {
    // Flatten features into rows, so field names work the same way.
    return body.features.map((f) => ({ ...f.properties, geometry: f.geometry }));
  }
  throw new Error("Unexpected response: expected a JSON array or a GeoJSON FeatureCollection");
}

/** Reads a position in any of the common shapes; returns [lng, lat] or null. */
function readPoint(value) {
  if (!value) return null;
  if (Array.isArray(value) && value.length >= 2) return [value[0], value[1]];
  if (value.type === "Point" && Array.isArray(value.coordinates)) return value.coordinates;
  if (value.geometry?.type === "Point") return value.geometry.coordinates;
  const lng = value.lon ?? value.lng ?? value.longitude;
  const lat = value.lat ?? value.latitude;
  return lng === undefined || lat === undefined ? null : [lng, lat];
}

function toFeatures(rows, city) {
  const { fields, keepStatuses, codeLength } = city.meters;
  const keep = new Set(keepStatuses);
  const [west, south, east, north] = city.bounds;
  const skipped = { statusNotKept: 0, noCode: 0, noPosition: 0, outOfBounds: 0, duplicate: 0 };
  const statuses = {};
  const seen = new Set();
  const features = [];

  for (const row of rows) {
    const status = row[fields.status] ?? "(none)";
    statuses[status] = (statuses[status] ?? 0) + 1;
    if (!keep.has(status)) { skipped.statusNotKept++; continue; }

    const code = row[fields.code];
    if (code === null || code === undefined || code === "") { skipped.noCode++; continue; }

    const point = readPoint(row[fields.point]);
    if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
      skipped.noPosition++;
      continue;
    }
    const [lng, lat] = point;
    if (lng < west || lng > east || lat < south || lat > north) { skipped.outOfBounds++; continue; }

    const id = String(row[fields.id]);
    if (seen.has(id)) { skipped.duplicate++; continue; }
    seen.add(id);

    features.push({
      type: "Feature",
      id,
      geometry: { type: "Point", coordinates: [round6(lng), round6(lat)] },
      properties: { code: String(code).padStart(codeLength, "0") },
    });
  }

  // Stable order, so a refresh only shows real changes in Git.
  features.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { features, skipped, statuses };
}

/** One feature per line: valid GeoJSON with readable diffs. */
function serialize(features) {
  const lines = features.map((f) => "  " + JSON.stringify(f));
  return `{"type":"FeatureCollection","features":[\n${lines.join(",\n")}\n]}\n`;
}

async function main() {
  const cityId = process.argv[2];
  const city = await loadCity(cityId);
  const outFile = join(ROOT, "public", "data", cityId, "meters.geojson");

  console.log(`Downloading parking meters for ${city.name}…`);
  const rows = await download(city.meters.url);
  const { features, skipped, statuses } = toFeatures(rows, city);

  if (features.length === 0) {
    throw new Error("No meters kept; refusing to write an empty file. Check the field names in cities.json.");
  }

  const text = serialize(features);
  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, text, "utf-8");

  console.log(`Downloaded: ${rows.length} meters`);
  console.log(`Statuses:   ${JSON.stringify(statuses)}`);
  console.log(`Skipped:    ${JSON.stringify(skipped)}`);
  console.log(`Kept:       ${features.length} meters`);
  console.log(`Wrote:      ${outFile} (${(Buffer.byteLength(text) / 1024).toFixed(0)} KB)`);
  console.log(`Credit:     ${city.meters.credit}`);
}

main().catch((err) => {
  console.error(`build-meters failed: ${err.message}`);
  process.exit(1);
});
