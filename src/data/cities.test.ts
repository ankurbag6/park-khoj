import { describe, expect, it } from "vitest";
import cities from "./cities.json";

const entries = Object.entries(cities);

describe("cities.json", () => {
  it("has at least one city", () => {
    expect(entries.length).toBeGreaterThan(0);
  });

  describe.each(entries)("%s", (id, city) => {
    it("uses a lowercase slug as its id (it becomes a folder name)", () => {
      expect(id).toMatch(/^[a-z0-9-]+$/);
    });

    it("has a name and region", () => {
      expect(city.name.trim()).not.toBe("");
      expect(city.region.trim()).not.toBe("");
    });

    it("has bounds as [west, south, east, north] in valid ranges", () => {
      const [west, south, east, north] = city.bounds;
      expect(city.bounds).toHaveLength(4);
      expect(west).toBeLessThan(east);
      expect(south).toBeLessThan(north);
      for (const lng of [west, east]) expect(Math.abs(lng)).toBeLessThanOrEqual(180);
      for (const lat of [south, north]) expect(Math.abs(lat)).toBeLessThanOrEqual(90);
    });

    it("has a Wikidata id for the OSM lot import", () => {
      expect(city.osm.wikidata).toMatch(/^Q\d+$/);
    });

    it("has a usable meter data source", () => {
      const { meters } = city;
      expect(meters.url).toMatch(/^https:\/\//);
      for (const field of ["id", "code", "status", "point"] as const) {
        expect(meters.fields[field].trim()).not.toBe("");
      }
      expect(meters.keepStatuses.length).toBeGreaterThan(0);
      for (const status of meters.keepStatuses) expect(status.trim()).not.toBe("");
      expect(Number.isInteger(meters.codeLength)).toBe(true);
      expect(meters.codeLength).toBeGreaterThan(0);
      expect(meters.operator).toMatch(/^[a-z0-9-]+$/);
      expect(meters.credit.trim()).not.toBe("");
    });
  });
});
