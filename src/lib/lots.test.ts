import type { Polygon } from "geojson";
import { describe, expect, it } from "vitest";
import { findOperator, mergeLots, osmAppsToProviders, type LotOverride, type OsmLots } from "./lots";
import type { Operator, Provider } from "./types";

const square: Polygon = {
  type: "Polygon",
  coordinates: [[[-123.2, 49.27], [-123.19, 49.27], [-123.19, 49.28], [-123.2, 49.28], [-123.2, 49.27]]],
};

const providers: Provider[] = [
  { id: "honk", name: "Honk", domain: "honkmobile.com", osmKey: "honkmobile" },
  { id: "paybyphone", name: "PayByPhone", domain: "paybyphone.com", osmKey: "paybyphone" },
  { id: "zipby", name: "ZipBy", domain: "zipby.com", osmKey: "zipby" },
  { id: "hangtag", name: "hangTag", domain: "hangtag.io", osmKey: "hangtag" },
];

const operators: Operator[] = [
  { id: "easypark", name: "EasyPark", aliases: ["Easy Park"], defaultApps: ["zipby", "paybyphone"] },
  { id: "impark", name: "Impark", aliases: [], defaultApps: ["hangtag"] },
  { id: "nobody", name: "Nobody Parking", aliases: [], defaultApps: [] },
];

function osm(...props: Record<string, unknown>[]): OsmLots {
  return {
    type: "FeatureCollection",
    features: props.map((p, i) => ({ type: "Feature", id: `way/${i + 1}`, geometry: square, properties: p })),
  };
}

const merge = (o: OsmLots, overrides: LotOverride[] = []) => mergeLots({ osm: o, overrides, operators, providers });

describe("findOperator", () => {
  it("matches by name, alias or id, ignoring case and extra spaces", () => {
    expect(findOperator("EasyPark", operators)?.id).toBe("easypark");
    expect(findOperator("  easy   PARK ", operators)?.id).toBe("easypark");
    expect(findOperator("impark", operators)?.id).toBe("impark");
  });

  it("returns undefined for unknown or missing names", () => {
    expect(findOperator("Costco", operators)).toBeUndefined();
    expect(findOperator(undefined, operators)).toBeUndefined();
  });
});

describe("osmAppsToProviders", () => {
  it("converts OSM names to provider ids, dropping unknown names and duplicates", () => {
    expect(osmAppsToProviders(["honkmobile", "mystery_app", "honkmobile"], providers)).toEqual([{ providerId: "honk" }]);
  });
});

describe("mergeLots: order of trust", () => {
  const override: LotOverride = {
    id: "spanish-banks",
    osmId: "way/1",
    name: "Spanish Banks Central",
    operator: "easypark",
    apps: [{ app: "zipby", zone: "1234" }, { app: "paybyphone" }],
    verified: false,
    checked: "2026-12-02",
  };

  it("a hand-checked override beats OSM tags and operator defaults", () => {
    const [lot] = merge(osm({ name: "OSM name", operator: "Impark", apps: ["honkmobile"] }), [override]);
    expect(lot.source).toBe("checked");
    expect(lot.apps).toEqual([{ providerId: "zipby", zone: "1234" }, { providerId: "paybyphone" }]);
    expect(lot.name).toBe("Spanish Banks Central");
    expect(lot.operatorId).toBe("easypark");
    expect(lot.checked).toBe("2026-12-02");
    expect(lot.verified).toBe(false);
    expect(lot.outline).toEqual(square);
  });

  it("OSM app tags beat operator defaults", () => {
    const [lot] = merge(osm({ operator: "Impark", apps: ["honkmobile"] }));
    expect(lot.source).toBe("osm");
    expect(lot.apps).toEqual([{ providerId: "honk" }]);
    expect(lot.operatorId).toBe("impark");
  });

  it("falls back to operator defaults when OSM has no known app tags", () => {
    const [lot] = merge(osm({ operator: "Easy Park", apps: ["mystery_app"] }));
    expect(lot.source).toBe("operator");
    expect(lot.apps).toEqual([{ providerId: "zipby" }, { providerId: "paybyphone" }]);
  });

  it("is unknown when nothing says which apps work, keeping the raw operator name", () => {
    const [lot] = merge(osm({ operator: "Costco", fee: "yes" }));
    expect(lot.source).toBe("unknown");
    expect(lot.apps).toEqual([]);
    expect(lot.operatorId).toBeUndefined();
    expect(lot.operatorName).toBe("Costco");
  });

  it("is unknown when the operator is known but has no default apps", () => {
    const [lot] = merge(osm({ operator: "Nobody Parking" }));
    expect(lot.source).toBe("unknown");
    expect(lot.operatorId).toBe("nobody");
  });
});

describe("mergeLots: ids and extra lots", () => {
  it("prefixes OSM ids and keeps the lot number", () => {
    const [lot] = merge(osm({ fee: "yes", ref: "106" }));
    expect(lot.id).toBe("osm:way/1");
    expect(lot.lotNumber).toBe("106");
  });

  it("adds an override without osmId as its own lot", () => {
    const lots = merge(osm({ fee: "yes" }), [
      { id: "new-lot", name: "New lot", geometry: square, apps: [{ app: "honk" }], verified: true, checked: "2026-12-01" },
    ]);
    expect(lots).toHaveLength(2);
    expect(lots[1]).toMatchObject({ id: "pk:new-lot", source: "checked", verified: true, apps: [{ providerId: "honk" }] });
  });

  it("skips an override whose OSM lot is gone and has no geometry of its own", () => {
    const lots = merge(osm({ fee: "yes" }), [{ id: "gone", osmId: "way/999", apps: [], verified: false }]);
    expect(lots).toHaveLength(1);
  });
});
