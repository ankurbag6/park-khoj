import { describe, expect, it } from "vitest";
import type { Spot } from "@/lib/types";
import { appsSummary, formatDistance, zoneLabel } from "./SpotList";

const spot = (over: Partial<Spot>): Spot => ({ id: "x", kind: "lot", name: "Lot", distanceM: 0, apps: [], ...over });

describe("formatDistance", () => {
  it("says 'here' inside or right next to a spot", () => {
    expect(formatDistance(0)).toBe("here");
    expect(formatDistance(4.9)).toBe("here");
  });

  it("rounds metres to the nearest 10, at least 10 m", () => {
    expect(formatDistance(5)).toBe("10 m");
    expect(formatDistance(44)).toBe("40 m");
    expect(formatDistance(45)).toBe("50 m");
    expect(formatDistance(994)).toBe("990 m");
  });

  it("switches to km from 1 km", () => {
    expect(formatDistance(995)).toBe("1.0 km");
    expect(formatDistance(1234)).toBe("1.2 km");
  });
});

describe("appsSummary and zoneLabel", () => {
  it("lists app names, or says they're not known", () => {
    const provider = (name: string) => ({ provider: { id: name.toLowerCase(), name, domain: "x.com" } });
    expect(appsSummary(spot({ apps: [provider("PayByPhone"), provider("HotSpot")] }))).toBe("PayByPhone, HotSpot");
    expect(appsSummary(spot({}))).toBe("Apps not known yet");
  });

  it("calls a meter's zone a pay code and a lot's a location", () => {
    expect(zoneLabel(spot({ kind: "meter" }))).toBe("Pay code");
    expect(zoneLabel(spot({ kind: "lot" }))).toBe("Location");
  });
});
