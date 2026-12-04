/**
 * Works out which parking apps apply where the user is standing.
 * See docs/data-design.md, section 7.
 *
 * Match order: inside a lot with known apps → meter within 30 m → inside a lot with
 * unknown apps → none. Most OSM lots have no app info, so a known meter beats an unknown lot.
 * The "pick your spot" list is always worked out: nearest meter as one entry, plus the
 * nearest lots with known apps, 5 in total, within 1 km.
 */
import { booleanPointInPolygon } from "@turf/boolean-point-in-polygon";
import { distance } from "@turf/distance";
import type {
  AccuracyLevel, AppAtSpot, LngLat, Lookup, Lot, LotSource, Match, Meter, Operator, Provider, ResolvedApp, Spot,
} from "./types";

export const GOOD_ACCURACY_M = 50;
export const FUZZY_ACCURACY_M = 150;
export const METER_RADIUS_M = 30;
export const NEARBY_COUNT = 5;
export const NEARBY_MAX_M = 1000;

export type MatchData = {
  lots: Lot[];
  meters: Meter[];
  /** Provider ids of the city's meter operator (cities.json meters.operator → operators.json). */
  meterApps: string[];
  providers: Provider[];
  operators: Operator[];
};

const TRUST: Record<LotSource, number> = { checked: 0, osm: 1, operator: 2, unknown: 3 };

const metres = (a: LngLat, b: LngLat) => distance(a, b, { units: "meters" });

/** good ≤50 m, fuzzy ≤150 m, poor above that or when there is no reading. */
export function accuracyLevel(accuracyM: number | undefined): AccuracyLevel {
  if (accuracyM === undefined || !Number.isFinite(accuracyM)) return "poor";
  if (accuracyM <= GOOD_ACCURACY_M) return "good";
  if (accuracyM <= FUZZY_ACCURACY_M) return "fuzzy";
  return "poor";
}

/** Attaches provider details; drops ids that aren't in providers.json. */
export function resolveApps(apps: AppAtSpot[], providers: Provider[]): ResolvedApp[] {
  return apps.flatMap(({ providerId, zone }) => {
    const provider = providers.find((p) => p.id === providerId);
    if (!provider) return [];
    return zone ? [{ provider, zone }] : [{ provider }];
  });
}

const meterAppsFor = (meter: Meter, data: MatchData) =>
  resolveApps(data.meterApps.map((providerId) => ({ providerId, zone: meter.code })), data.providers);

/** 0 inside the outline, otherwise the distance to its nearest corner (close enough for lots). */
function distanceToLot(position: LngLat, lot: Lot): number {
  if (booleanPointInPolygon(position, lot.outline)) return 0;
  const polygons = lot.outline.type === "Polygon" ? [lot.outline.coordinates] : lot.outline.coordinates;
  let best = Infinity;
  for (const polygon of polygons) {
    for (const corner of polygon[0]) best = Math.min(best, metres(position, corner as LngLat));
  }
  return best;
}

function lotName(lot: Lot, operators: Operator[]): string {
  return lot.name ?? operators.find((o) => o.id === lot.operatorId)?.name ?? lot.operatorName ?? "Parking lot";
}

function nearestMeter(position: LngLat, meters: Meter[]): { meter: Meter; distanceM: number } | undefined {
  let found: { meter: Meter; distanceM: number } | undefined;
  for (const meter of meters) {
    const d = metres(position, meter.position);
    if (!found || d < found.distanceM) found = { meter, distanceM: d };
  }
  return found;
}

function bestMatch(
  position: LngLat,
  lotsHere: Lot[],
  meter: { meter: Meter; distanceM: number } | undefined,
  data: MatchData,
): Match {
  const lot = [...lotsHere].sort((a, b) => TRUST[a.source] - TRUST[b.source])[0];
  const lotMatch = (l: Lot): Match => ({ kind: "lot", lot: l, apps: resolveApps(l.apps, data.providers) });

  if (lot && lot.source !== "unknown") return lotMatch(lot);
  if (meter && meter.distanceM <= METER_RADIUS_M) {
    return { kind: "meter", meter: meter.meter, distanceM: meter.distanceM, apps: meterAppsFor(meter.meter, data) };
  }
  if (lot) return lotMatch(lot);
  return { kind: "none" };
}

function nearbySpots(
  position: LngLat,
  meter: { meter: Meter; distanceM: number } | undefined,
  data: MatchData,
): Spot[] {
  const spots: Spot[] = [];
  if (meter && meter.distanceM <= NEARBY_MAX_M) {
    spots.push({
      id: `meter:${meter.meter.id}`,
      kind: "meter",
      name: "Street meter",
      distanceM: meter.distanceM,
      apps: meterAppsFor(meter.meter, data),
    });
  }
  // Lots with unknown apps still match when you're inside one, but don't help in a list.
  const lots = data.lots
    .filter((lot) => lot.apps.length > 0)
    .map((lot) => ({ lot, d: distanceToLot(position, lot) }))
    .filter(({ d }) => d <= NEARBY_MAX_M)
    .sort((a, b) => a.d - b.d)
    .slice(0, NEARBY_COUNT - spots.length);
  for (const { lot, d } of lots) {
    spots.push({
      id: lot.id,
      kind: "lot",
      name: lotName(lot, data.operators),
      distanceM: d,
      apps: resolveApps(lot.apps, data.providers),
    });
  }
  return spots.sort((a, b) => a.distanceM - b.distanceM);
}

/**
 * Everything the screens need for one location reading.
 * Pass position null when location is denied or unavailable: accuracy is "poor",
 * there is no match and the list is empty.
 */
export function lookup(position: LngLat | null, accuracyM: number | undefined, data: MatchData): Lookup {
  if (!position) return { accuracy: "poor", match: { kind: "none" }, nearby: [] };

  const meter = nearestMeter(position, data.meters);
  const lotsHere = data.lots.filter((lot) => booleanPointInPolygon(position, lot.outline));
  return {
    accuracy: accuracyLevel(accuracyM),
    match: bestMatch(position, lotsHere, meter, data),
    nearby: nearbySpots(position, meter, data),
  };
}
