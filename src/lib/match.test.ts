import type { Polygon } from "geojson";
import { describe, expect, it } from "vitest";
import { accuracyLevel, lookup, resolveApps, type MatchData } from "./match";
import type { LngLat, Lot, LotSource, Meter, Operator, Provider } from "./types";

// Near Spanish Banks. 0.0001° of latitude ≈ 11 m; 0.0001° of longitude ≈ 7 m here.
const ORIGIN: LngLat = [-123.2, 49.27];
const at = (east: number, north: number): LngLat => [ORIGIN[0] + east * 1e-4, ORIGIN[1] + north * 1e-4];

/** A box from (east, north) to (east + w, north + h), in units of 0.0001°. */
function box(east: number, north: number, w = 5, h = 5): Polygon {
  const [a, b, c, d] = [at(east, north), at(east + w, north), at(east + w, north + h), at(east, north + h)];
  return { type: "Polygon", coordinates: [[a, b, c, d, a]] };
}

function lot(id: string, outline: Polygon, source: LotSource, extra: Partial<Lot> = {}): Lot {
  const apps = source === "unknown" ? [] : [{ providerId: "honk", zone: "777" }];
  return { id, outline, source, apps, verified: false, ...extra };
}

const providers: Provider[] = [
  { id: "paybyphone", name: "PayByPhone", domain: "paybyphone.com" },
  { id: "hotspot", name: "HotSpot", domain: "hotspotparking.com" },
  { id: "honk", name: "Honk", domain: "honkmobile.com" },
];
const operators: Operator[] = [{ id: "easypark", name: "EasyPark", aliases: [], defaultApps: ["honk"] }];
const meter = (id: string, position: LngLat, code = "50953"): Meter => ({ id, position, code });

function data(lots: Lot[], meters: Meter[]): MatchData {
  return { lots, meters, meterApps: ["paybyphone", "hotspot"], providers, operators };
}

describe("accuracyLevel", () => {
  it("uses 50 m and 150 m as the edges, inclusive", () => {
    expect(accuracyLevel(5)).toBe("good");
    expect(accuracyLevel(50)).toBe("good");
    expect(accuracyLevel(50.1)).toBe("fuzzy");
    expect(accuracyLevel(150)).toBe("fuzzy");
    expect(accuracyLevel(150.1)).toBe("poor");
    expect(accuracyLevel(undefined)).toBe("poor");
    expect(accuracyLevel(NaN)).toBe("poor");
  });
});

describe("resolveApps", () => {
  it("attaches providers and drops unknown provider ids", () => {
    const apps = resolveApps([{ providerId: "honk", zone: "1" }, { providerId: "nope" }], providers);
    expect(apps).toEqual([{ provider: providers[2], zone: "1" }]);
  });
});

describe("lookup: match", () => {
  it("inside a lot → that lot's apps", () => {
    const { match } = lookup(at(2, 2), 10, data([lot("osm:way/1", box(0, 0), "checked")], []));
    expect(match.kind).toBe("lot");
    if (match.kind !== "lot") return;
    expect(match.lot.id).toBe("osm:way/1");
    expect(match.apps).toEqual([{ provider: providers[2], zone: "777" }]);
  });

  it("near a meter (≤30 m) → meter apps with the pay code as zone", () => {
    const { match } = lookup(at(0, 2), 10, data([], [meter("M1", at(0, 0), "50953")]));
    expect(match.kind).toBe("meter");
    if (match.kind !== "meter") return;
    expect(match.distanceM).toBeGreaterThan(20);
    expect(match.distanceM).toBeLessThan(25);
    expect(match.apps.map((a) => [a.provider.id, a.zone])).toEqual([
      ["paybyphone", "50953"],
      ["hotspot", "50953"],
    ]);
  });

  it("a meter just over 30 m away is not a match", () => {
    const { match } = lookup(at(0, 3), 10, data([], [meter("M1", at(0, 0))])); // ≈ 33 m
    expect(match.kind).toBe("none");
  });

  it("inside a known lot with a meter next to it → the lot wins", () => {
    const { match } = lookup(at(2, 2), 10, data([lot("osm:way/1", box(0, 0), "osm")], [meter("M1", at(2, 3))]));
    expect(match.kind).toBe("lot");
  });

  it("inside an unknown lot with a meter within 30 m → the meter wins", () => {
    const { match } = lookup(at(2, 2), 10, data([lot("osm:way/1", box(0, 0), "unknown")], [meter("M1", at(2, 3))]));
    expect(match.kind).toBe("meter");
  });

  it("inside an unknown lot with no meter nearby → the unknown lot", () => {
    const { match } = lookup(at(2, 2), 10, data([lot("osm:way/1", box(0, 0), "unknown")], [meter("M1", at(2, 50))]));
    expect(match.kind).toBe("lot");
  });

  it("inside two overlapping lots → the more trusted one", () => {
    const lots = [lot("osm:way/1", box(0, 0), "operator"), lot("pk:checked", box(1, 1), "checked")];
    const { match } = lookup(at(2, 2), 10, data(lots, []));
    expect(match.kind === "lot" && match.lot.id).toBe("pk:checked");
  });

  it("far from everything → none and an empty list", () => {
    const result = lookup([-122.0, 50.0], 10, data([lot("osm:way/1", box(0, 0), "osm")], [meter("M1", at(0, 0))]));
    expect(result.match.kind).toBe("none");
    expect(result.nearby).toEqual([]);
  });

  it("no position (denied) → poor, none, empty list", () => {
    expect(lookup(null, undefined, data([], [meter("M1", at(0, 0))]))).toEqual({
      accuracy: "poor",
      match: { kind: "none" },
      nearby: [],
    });
  });

  it("still works out the match when accuracy is poor; the screen decides what to show", () => {
    const result = lookup(at(0, 1), 500, data([], [meter("M1", at(0, 0))]));
    expect(result.accuracy).toBe("poor");
    expect(result.match.kind).toBe("meter");
  });
});

describe("lookup: pick your spot list", () => {
  const meters = [meter("M1", at(0, 1), "11111"), meter("M2", at(0, 2), "22222"), meter("M3", at(0, 3), "33333")];
  const lots = [10, 20, 30, 40, 50, 60].map((n) =>
    lot(`osm:way/${n}`, box(n, 0), "operator", { operatorId: n === 10 ? "easypark" : undefined, name: n === 20 ? "Beach lot" : undefined }),
  );

  it("has the nearest meter once, plus the nearest lots, 5 in total, sorted by distance", () => {
    const { nearby } = lookup(at(0, 0), 10, data(lots, meters));
    expect(nearby).toHaveLength(5);
    expect(nearby.filter((s) => s.kind === "meter")).toHaveLength(1);
    expect(nearby[0]).toMatchObject({ id: "meter:M1", kind: "meter", name: "Street meter" });
    expect(nearby[0].apps[0].zone).toBe("11111");
    expect(nearby.slice(1).map((s) => s.id)).toEqual(["osm:way/10", "osm:way/20", "osm:way/30", "osm:way/40"]);
    const distances = nearby.map((s) => s.distanceM);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });

  it("names lots by name, then operator, then 'Parking lot'", () => {
    const { nearby } = lookup(at(0, 0), 10, data(lots, []));
    expect(nearby.map((s) => s.name).slice(0, 3)).toEqual(["EasyPark", "Beach lot", "Parking lot"]);
  });

  it("gives 5 lots when there is no meter within 1 km", () => {
    const { nearby } = lookup(at(0, 0), 10, data(lots, [meter("far", at(0, 2000))]));
    expect(nearby).toHaveLength(5);
    expect(nearby.every((s) => s.kind === "lot")).toBe(true);
  });

  it("leaves out lots with unknown apps, even when they are nearest", () => {
    const unknown = lot("osm:way/unknown", box(0, 0), "unknown");
    const { nearby } = lookup(at(2, 2), 10, data([unknown, ...lots], []));
    expect(nearby.map((s) => s.id)).not.toContain("osm:way/unknown");
    expect(nearby).toHaveLength(5);
  });

  it("gives distance 0 for the lot you're standing in", () => {
    const { nearby } = lookup(at(12, 2), 10, data(lots, []));
    expect(nearby[0]).toMatchObject({ id: "osm:way/10", distanceM: 0 });
  });
});
