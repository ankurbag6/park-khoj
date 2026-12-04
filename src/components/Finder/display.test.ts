import type { Polygon } from "geojson";
import { describe, expect, it } from "vitest";
import type { Lot, Match, Operator } from "@/lib/types";
import { listTitle, lotTitle, monthYear, problemText, sections, sourceText } from "./display";

const outline: Polygon = { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };
const lot = (over: Partial<Lot>): Lot => ({ id: "osm:way/1", outline, apps: [], source: "unknown", verified: false, ...over });
const operators: Operator[] = [{ id: "easypark", name: "EasyPark", aliases: [], defaultApps: ["honk"] }];
const none: Match = { kind: "none" };
const lotMatch: Match = { kind: "lot", lot: lot({}), apps: [] };

describe("sections", () => {
  it("good accuracy: the match only, plus the list when nothing matched", () => {
    expect(sections("good", lotMatch, 3)).toEqual({ match: true, list: false, unmapped: false });
    expect(sections("good", none, 3)).toEqual({ match: true, list: true, unmapped: false });
  });

  it("fuzzy accuracy: the match as a best guess, plus the list", () => {
    expect(sections("fuzzy", lotMatch, 3)).toEqual({ match: true, list: true, unmapped: false });
  });

  it("poor accuracy: the list only", () => {
    expect(sections("poor", lotMatch, 3)).toEqual({ match: false, list: true, unmapped: false });
  });

  it("nothing matched and nothing nearby: one 'not mapped' block", () => {
    expect(sections("good", none, 0)).toEqual({ match: false, list: false, unmapped: true });
    expect(sections("poor", lotMatch, 0)).toEqual({ match: false, list: false, unmapped: true });
  });

  it("a match with nothing else nearby: the match, and no empty list", () => {
    expect(sections("fuzzy", lotMatch, 0)).toEqual({ match: true, list: false, unmapped: false });
  });
});

describe("listTitle", () => {
  it("only asks 'Not sure?' when there is a match", () => {
    expect(listTitle(true, lotMatch)).toBe("Not sure? Pick your spot");
    expect(listTitle(true, none)).toBe("Parking nearby");
    expect(listTitle(false, lotMatch)).toBe("Pick your spot");
  });
});

describe("sourceText", () => {
  it("says where a lot's apps came from", () => {
    expect(sourceText(lot({ source: "checked", verified: true, checked: "2026-12-02" }), operators)).toBe("Checked Dec 2026");
    expect(sourceText(lot({ source: "checked", verified: false }), operators)).toBe("Draft, not yet checked on site");
    expect(sourceText(lot({ source: "osm" }), operators)).toBe("From OpenStreetMap");
    expect(sourceText(lot({ source: "operator", operatorId: "easypark" }), operators)).toBe("Based on the operator (EasyPark)");
    expect(sourceText(lot({ source: "unknown", operatorName: "Costco" }), operators)).toBe("Run by Costco");
    expect(sourceText(lot({ source: "unknown" }), operators)).toBe("Apps not known yet");
  });
});

describe("helpers", () => {
  it("monthYear formats ISO dates", () => {
    expect(monthYear("2026-01-15")).toBe("Jan 2026");
    expect(monthYear("2026-12-02")).toBe("Dec 2026");
  });

  it("lotTitle prefers the name, then the operator", () => {
    expect(lotTitle(lot({ name: "Spanish Banks Central" }), operators)).toBe("Spanish Banks Central");
    expect(lotTitle(lot({ operatorId: "easypark" }), operators)).toBe("EasyPark");
    expect(lotTitle(lot({ operatorName: "Costco" }), operators)).toBe("Costco");
    expect(lotTitle(lot({}), operators)).toBe("Parking lot");
  });

  it("problemText explains each location problem", () => {
    expect(problemText("denied")).toMatch(/blocked/);
    expect(problemText("timeout")).toMatch(/too long/);
    expect(problemText("unavailable")).toMatch(/isn't available/);
  });
});
