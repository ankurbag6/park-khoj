/**
 * Finder's wording and "what to show" rules. Plain functions, no React,
 * so every rule is covered by display.test.ts.
 */
import type { AccuracyLevel, LocationState, Lot, Match, Operator } from "@/lib/types";

export type Sections = { match: boolean; list: boolean; unmapped: boolean };

/**
 * Which parts of the result screen to show. "unmapped" replaces everything else when
 * there's nothing to show: no match on screen and nothing nearby.
 */
export function sections(accuracy: AccuracyLevel, match: Match, nearbyCount: number): Sections {
  const showMatch = accuracy !== "poor";
  if (nearbyCount === 0 && (!showMatch || match.kind === "none")) return { match: false, list: false, unmapped: true };
  const wantList = accuracy !== "good" || match.kind === "none";
  return { match: showMatch, list: wantList && nearbyCount > 0, unmapped: false };
}

/** "Not sure?" only makes sense when there is a match to be unsure about. */
export function listTitle(showsMatch: boolean, match: Match): string {
  if (!showsMatch) return "Pick your spot";
  return match.kind === "none" ? "Parking nearby" : "Not sure? Pick your spot";
}

export function problemText(status: LocationState["status"]): string {
  if (status === "denied") return "Location is blocked for this site. Allow location for this site in your browser settings, then try again.";
  if (status === "timeout") return "Finding your location took too long. Step outside or away from tall buildings and try again.";
  return "Your location isn't available right now.";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-02" → "Dec 2026". */
export function monthYear(isoDate: string): string {
  const [year, month] = isoDate.split("-").map(Number);
  return `${MONTHS[month - 1]} ${year}`;
}

/** Where a lot's apps came from, in words. */
export function sourceText(lot: Lot, operators: Operator[]): string {
  const operatorName = operators.find((o) => o.id === lot.operatorId)?.name;
  switch (lot.source) {
    case "checked":
      if (!lot.verified) return "Draft, not yet checked on site";
      return lot.checked ? `Checked ${monthYear(lot.checked)}` : "Checked on site";
    case "osm":
      return "From OpenStreetMap";
    case "operator":
      return operatorName ? `Based on the operator (${operatorName})` : "Based on the operator";
    default:
      return operatorName || lot.operatorName ? `Run by ${operatorName ?? lot.operatorName}` : "Apps not known yet";
  }
}

export function lotTitle(lot: Lot, operators: Operator[]): string {
  return lot.name ?? operators.find((o) => o.id === lot.operatorId)?.name ?? lot.operatorName ?? "Parking lot";
}
