/**
 * Merges a city's OSM lots, hand-checked overrides and operator defaults into Lot[].
 * Order of trust (docs/data-design.md, section 6):
 *   1. hand-checked override  → source "checked"
 *   2. OSM payment:* app tags → source "osm"
 *   3. operator defaults      → source "operator"
 *   4. nothing known          → source "unknown", apps []
 * Plain functions with no city-specific values, so they work for any city.
 */
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type { AppAtSpot, Lot, Operator, Provider } from "./types";

/** Properties written by scripts/build-lots.mjs. `apps` holds raw OSM names, e.g. "honkmobile". */
export type OsmLotProps = {
  name?: string;
  operator?: string;
  ref?: string;
  fee?: string;
  access?: string;
  parking?: string;
  apps?: string[];
};

export type OsmLots = FeatureCollection<Polygon | MultiPolygon, OsmLotProps>;

/** One entry in src/data/<city>/lots-overrides.json. */
export type LotOverride = {
  id: string;
  /** The OSM lot this corrects, e.g. "way/123456". Without it, `geometry` is required. */
  osmId?: string;
  geometry?: Polygon | MultiPolygon;
  name?: string;
  /** Operator id from operators.json. */
  operator?: string;
  apps: { app: string; zone?: string }[];
  verified: boolean;
  checked?: string;
  note?: string;
};

export type MergeInput = {
  osm: OsmLots;
  overrides: LotOverride[];
  operators: Operator[];
  providers: Provider[];
};

/** Lowercase, trimmed, single spaces: "  Easy  Park " → "easy park". */
const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** Finds an operator by its id, name or one of its aliases, ignoring case and extra spaces. */
export function findOperator(text: string | undefined, operators: Operator[]): Operator | undefined {
  if (!text) return undefined;
  const wanted = normalize(text);
  return operators.find(
    (op) =>
      normalize(op.id) === wanted ||
      normalize(op.name) === wanted ||
      op.aliases.some((alias) => normalize(alias) === wanted),
  );
}

/** Turns raw OSM app names into provider ids using each provider's osmKey. Unknown names are dropped. */
export function osmAppsToProviders(osmApps: string[] | undefined, providers: Provider[]): AppAtSpot[] {
  const ids = new Set<string>();
  for (const name of osmApps ?? []) {
    const provider = providers.find((p) => p.osmKey === name);
    if (provider) ids.add(provider.id);
  }
  return [...ids].map((providerId) => ({ providerId }));
}

const fromOverride = (o: LotOverride): AppAtSpot[] =>
  o.apps.map(({ app, zone }) => (zone ? { providerId: app, zone } : { providerId: app }));

function osmLot(
  feature: Feature<Polygon | MultiPolygon, OsmLotProps>,
  override: LotOverride | undefined,
  { operators, providers }: MergeInput,
): Lot {
  const props = feature.properties ?? {};
  const operator = findOperator(override?.operator ?? props.operator, operators);
  const base = {
    id: `osm:${feature.id}`,
    name: override?.name ?? props.name,
    outline: feature.geometry,
    operatorId: operator?.id,
    operatorName: operator ? undefined : props.operator,
    lotNumber: props.ref,
  };

  if (override) {
    return { ...base, apps: fromOverride(override), source: "checked", verified: override.verified, checked: override.checked };
  }
  const osmApps = osmAppsToProviders(props.apps, providers);
  if (osmApps.length) return { ...base, apps: osmApps, source: "osm", verified: false };
  if (operator?.defaultApps.length) {
    return { ...base, apps: operator.defaultApps.map((providerId) => ({ providerId })), source: "operator", verified: false };
  }
  return { ...base, apps: [], source: "unknown", verified: false };
}

/**
 * Returns one Lot per OSM lot, plus one per override that adds a lot OSM doesn't have.
 * An override whose osmId isn't in the OSM file is kept only if it has its own geometry.
 */
export function mergeLots(input: MergeInput): Lot[] {
  const byOsmId = new Map<string, LotOverride>();
  for (const o of input.overrides) if (o.osmId) byOsmId.set(o.osmId, o);

  const osmIds = new Set<string>();
  const lots: Lot[] = input.osm.features.map((feature) => {
    const id = String(feature.id);
    osmIds.add(id);
    return osmLot(feature, byOsmId.get(id), input);
  });

  for (const o of input.overrides) {
    if (o.osmId && osmIds.has(o.osmId)) continue;
    if (!o.geometry) continue;
    lots.push({
      id: `pk:${o.id}`,
      name: o.name,
      outline: o.geometry,
      operatorId: findOperator(o.operator, input.operators)?.id,
      apps: fromOverride(o),
      source: "checked",
      verified: o.verified,
      checked: o.checked,
    });
  }
  return lots;
}
