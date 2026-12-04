import { booleanPointInPolygon } from "@turf/boolean-point-in-polygon";
import { describe, expect, it } from "vitest";
import { mergeLots, type LotOverride, type OsmLots } from "@/lib/lots";
import type { Operator, Provider } from "@/lib/types";
import citiesJson from "../cities.json";
import operatorsJson from "../operators.json";
import providersJson from "../providers.json";
import { readFileSync } from "node:fs";
import overridesJson from "./lots-overrides.json";

const overrides = overridesJson as LotOverride[];
const osm = JSON.parse(readFileSync(new URL("./lots.osm.geojson", import.meta.url), "utf-8")) as OsmLots;
const operators = operatorsJson as Operator[];
const providers = providersJson as Provider[];
const [west, south, east, north] = citiesJson.vancouver.bounds;
const osmIds = new Set(osm.features.map((f) => String(f.id)));

const ALLOWED = new Set(["id", "osmId", "geometry", "name", "operator", "apps", "verified", "checked", "note"]);

describe("vancouver/lots-overrides.json", () => {
  it("has entries with unique slug ids", () => {
    const ids = overrides.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("no two entries correct the same OSM lot", () => {
    const linked = overrides.flatMap((o) => (o.osmId ? [o.osmId] : []));
    expect(new Set(linked).size).toBe(linked.length);
  });

  it.each(overrides)("$id has no unknown fields", (o) => {
    for (const key of Object.keys(o)) expect(ALLOWED.has(key), key).toBe(true);
  });

  it.each(overrides)("$id points to an OSM lot that exists, or has its own outline inside the city", (o) => {
    if (o.osmId) {
      expect(osmIds.has(o.osmId), `${o.osmId} is not in lots.osm.geojson`).toBe(true);
      return;
    }
    expect(o.geometry, "needs osmId or geometry").toBeDefined();
    const rings = o.geometry!.type === "Polygon" ? [o.geometry!.coordinates[0]] : o.geometry!.coordinates.map((p) => p[0]);
    for (const ring of rings) {
      expect(ring.length).toBeGreaterThanOrEqual(4);
      expect(ring[0]).toEqual(ring[ring.length - 1]);
      for (const [lng, lat] of ring) {
        expect(lng >= west && lng <= east && lat >= south && lat <= north, `${lng},${lat} outside the city`).toBe(true);
      }
    }
  });

  it.each(overrides)("$id has a name, known apps and a known operator", (o) => {
    expect(o.name?.trim()).toBeTruthy();
    expect(o.apps.length).toBeGreaterThan(0);
    for (const { app } of o.apps) expect(providers.some((p) => p.id === app), `unknown app "${app}"`).toBe(true);
    if (o.operator) expect(operators.some((op) => op.id === o.operator), `unknown operator "${o.operator}"`).toBe(true);
  });

  it.each(overrides)("$id: verified entries have a valid date checked; drafts have a note", (o) => {
    if (o.checked !== undefined) {
      expect(o.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(o.checked))).toBe(false);
    }
    if (o.verified) expect(o.checked, "verified entries need a date checked").toBeDefined();
    else expect(o.note?.trim(), "drafts need a note saying what to check").toBeTruthy();
  });

  it("merges with the real OSM file: every entry becomes a checked lot", () => {
    const lots = mergeLots({ osm, overrides, operators, providers });
    for (const o of overrides) {
      const lot = lots.find((l) => l.id === (o.osmId ? `osm:${o.osmId}` : `pk:${o.id}`));
      expect(lot, o.id).toBeDefined();
      expect(lot!.source).toBe("checked");
      expect(lot!.name).toBe(o.name);
    }
  });

  it("a point inside Spanish Banks Central matches that lot's outline", () => {
    const lot = osm.features.find((f) => f.id === "way/116785511")!;
    expect(booleanPointInPolygon([-123.22345, 49.27752], lot.geometry)).toBe(true);
  });
});
