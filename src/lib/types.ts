/**
 * Shared types for ParkKhoj. See docs/data-design.md, section 4.
 * Types only: no logic lives here.
 */
import type { MultiPolygon, Polygon } from "geojson";

/** A position as [longitude, latitude], the GeoJSON order. */
export type LngLat = [lng: number, lat: number];

/** A parking app (PayByPhone, HotSpot, Honk…), from providers.json. */
export type Provider = {
  /** Stable slug used everywhere else, e.g. "paybyphone". */
  id: string;
  /** Shown to users. */
  name: string;
  /** Shown before the user leaves ParkKhoj, e.g. "paybyphone.com". */
  domain: string;
  /** Web or guest checkout page. */
  webUrl?: string;
  /** Checkout link that opens at a zone; "{zone}" is replaced. Only set once confirmed to work. */
  webUrlWithZone?: string;
  /** Link that opens the installed app. Only set once confirmed to work. */
  appUrl?: string;
  /** App Store page. */
  ios?: string;
  /** Google Play page. */
  android?: string;
  /** Name in the OSM tag payment:<osmKey>, e.g. "honkmobile" for Honk. */
  osmKey?: string;
};

/** Who runs a lot, and the apps their lots usually take, from operators.json. */
export type Operator = {
  id: string;
  name: string;
  /** Other spellings found in OSM, e.g. "Easy Park". Matched ignoring case and extra spaces. */
  aliases: string[];
  /** Provider ids used when a lot has no hand-checked entry and no OSM app tags. */
  defaultApps: string[];
};

/** An app accepted at a spot, as stored. The zone code can differ per app. */
export type AppAtSpot = {
  providerId: string;
  zone?: string;
};

/** An app accepted at a spot, ready to show. */
export type ResolvedApp = {
  provider: Provider;
  zone?: string;
};

/** Where a lot's apps came from, most trusted first. */
export type LotSource = "checked" | "osm" | "operator" | "unknown";

/** A parking lot after merging OSM data, hand-checked overrides and operator defaults. */
export type Lot = {
  /** "osm:way/123" for OSM lots, "pk:spanish-banks-central" for hand-added lots. */
  id: string;
  name?: string;
  outline: Polygon | MultiPolygon;
  /** Matched against operators.json. */
  operatorId?: string;
  /** Raw OSM operator text, kept when it doesn't match a known operator. */
  operatorName?: string;
  /** Lot number from the OSM ref tag. */
  lotNumber?: string;
  apps: AppAtSpot[];
  source: LotSource;
  /** False for drafts nobody has checked on site yet. */
  verified: boolean;
  /** Date the lot was last checked, as an ISO date ("2026-12-02"). */
  checked?: string;
};

/** A City of Vancouver street meter. */
export type Meter = {
  /** City meter id, e.g. "LB2118". */
  id: string;
  position: LngLat;
  /** 5-digit pay code (the City's mobile_payment_number), e.g. "50953". */
  code: string;
};

/** How far to trust the GPS fix: good ≤50 m, fuzzy 50–150 m, poor >150 m. */
export type AccuracyLevel = "good" | "fuzzy" | "poor";

/** What the browser's location lookup has given us so far. */
export type LocationState =
  | { status: "asking" }
  | { status: "denied" }
  | { status: "unavailable" | "timeout" }
  | { status: "found"; position: LngLat; accuracyM: number };

/** The single best answer for where the user is standing. */
export type Match =
  | { kind: "lot"; lot: Lot; apps: ResolvedApp[] }
  | { kind: "meter"; meter: Meter; distanceM: number; apps: ResolvedApp[] }
  | { kind: "none" };

/** One entry in the "pick your spot" list. */
export type Spot = {
  id: string;
  kind: "lot" | "meter";
  name: string;
  distanceM: number;
  apps: ResolvedApp[];
};

/** Everything the screens need after one location lookup. */
export type Lookup = {
  accuracy: AccuracyLevel;
  /** Shown when accuracy is good or fuzzy. */
  match: Match;
  /** The "pick your spot" list: nearest meter plus nearest lots, 5 in total. */
  nearby: Spot[];
};

/** What goes into a "This is wrong / not listed" report link. */
export type ReportInput = {
  spotId?: string;
  spotName?: string;
  /** Only if the user opts in, rounded to about 100 m. */
  position?: LngLat;
};
