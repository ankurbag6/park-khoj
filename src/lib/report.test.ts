import { describe, expect, it } from "vitest";
import { isReportFormSet, REPORT_FORM, reportUrl, roundedLocation } from "./report";

const realForm = {
  url: "https://docs.google.com/forms/d/e/1FAIpQLSexample/viewform",
  fields: { spotId: "entry.111", spotName: "entry.222", location: "entry.333" },
};
const params = (url: string) => new URL(url).searchParams;

describe("reportUrl", () => {
  it("never includes a location unless one is given", () => {
    const url = reportUrl({ spotId: "osm:way/1", spotName: "Lot" }, realForm);
    expect(params(url).has("entry.333")).toBe(false);
    expect(url).not.toMatch(/49\.|123\./);
  });

  it("includes the rounded location when the user opted in", () => {
    const url = reportUrl({ position: [-123.22345, 49.27752] }, realForm);
    expect(params(url).get("entry.333")).toBe("49.278,-123.223");
  });

  it("fills spot id and name, encoding spaces and symbols", () => {
    const url = reportUrl({ spotId: "osm:way/116785511", spotName: "Spanish Banks & Co" }, realForm);
    expect(url.startsWith(`${realForm.url}?usp=pp_url&`)).toBe(true);
    expect(params(url).get("entry.111")).toBe("osm:way/116785511");
    expect(params(url).get("entry.222")).toBe("Spanish Banks & Co");
    expect(url).not.toContain("Spanish Banks & Co");
  });

  it("leaves out missing fields, for a 'not listed' report", () => {
    const url = reportUrl({}, realForm);
    expect([...params(url).keys()]).toEqual(["usp"]);
  });
});

describe("roundedLocation", () => {
  it("rounds to 3 decimals and writes lat,lng", () => {
    expect(roundedLocation([-123.1, 49.2])).toBe("49.200,-123.100");
    expect(roundedLocation([-123.0004, 49.0005])).toBe("49.001,-123.000");
  });
});

describe("isReportFormSet", () => {
  it("is false for the placeholder settings and true for a real form", () => {
    expect(isReportFormSet(REPORT_FORM)).toBe(false);
    expect(isReportFormSet(realForm)).toBe(true);
  });
});
