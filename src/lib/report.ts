/**
 * Builds the pre-filled Google Form link for "This is wrong / not listed".
 * Reports land in a Google Sheet; there is no ParkKhoj backend.
 *
 * Privacy: the user's location is only added when the caller passes `position`,
 * which the screen does only if the user ticks the box. It is rounded to
 * 3 decimals (about 110 m north–south, 70 m east–west in Vancouver).
 */
import type { LngLat, ReportInput } from "./types";

/**
 * Replace these with the real form once it exists: open the form, ⋮ → "Get pre-filled link",
 * fill each field, and copy the address and the entry.<number> ids from the link it gives.
 */
export const REPORT_FORM = {
  url: "https://docs.google.com/forms/d/e/FORM_ID_PLACEHOLDER/viewform",
  fields: {
    spotId: "entry.0000000001",
    spotName: "entry.0000000002",
    location: "entry.0000000003",
  },
};

const PLACEHOLDER = /PLACEHOLDER|entry\.0{6,}/;

/** False while the form settings above are still placeholders; the screen hides the link then. */
export function isReportFormSet(form = REPORT_FORM): boolean {
  return !PLACEHOLDER.test(JSON.stringify(form));
}

/** "lat,lng" rounded to 3 decimals, the order Google Maps accepts when pasted. */
export function roundedLocation([lng, lat]: LngLat): string {
  const r = (n: number) => (Math.round(n * 1000) / 1000).toFixed(3);
  return `${r(lat)},${r(lng)}`;
}

export function reportUrl(input: ReportInput, form = REPORT_FORM): string {
  const params = new URLSearchParams({ usp: "pp_url" });
  if (input.spotId) params.set(form.fields.spotId, input.spotId);
  if (input.spotName) params.set(form.fields.spotName, input.spotName);
  if (input.position) params.set(form.fields.location, roundedLocation(input.position));
  return `${form.url}?${params}`;
}
