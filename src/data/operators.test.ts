import { describe, expect, it } from "vitest";
import type { Operator, Provider } from "@/lib/types";
import citiesJson from "./cities.json";
import operatorsJson from "./operators.json";
import providersJson from "./providers.json";

const operators = operatorsJson as Operator[];
const providerIds = new Set((providersJson as Provider[]).map((p) => p.id));
const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

describe("operators.json", () => {
  it("has operators with unique slug ids", () => {
    expect(operators.length).toBeGreaterThan(0);
    const ids = operators.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it.each(operators)("$id has a name, aliases and known default apps", (o) => {
    expect(o.name.trim()).not.toBe("");
    expect(Array.isArray(o.aliases)).toBe(true);
    expect(Array.isArray(o.defaultApps)).toBe(true);
    expect(new Set(o.defaultApps).size, "duplicate apps").toBe(o.defaultApps.length);
    for (const app of o.defaultApps) expect(providerIds.has(app), `unknown provider "${app}"`).toBe(true);
  });

  it("no name or alias points to two operators", () => {
    const seen = new Map<string, string>();
    for (const o of operators) {
      for (const text of [o.id, o.name, ...o.aliases]) {
        const key = normalize(text);
        const owner = seen.get(key);
        expect(owner === undefined || owner === o.id, `"${text}" is used by ${owner} and ${o.id}`).toBe(true);
        seen.set(key, o.id);
      }
    }
  });

  it("every city's meter operator exists and has default apps", () => {
    for (const [cityId, city] of Object.entries(citiesJson)) {
      const op = operators.find((o) => o.id === city.meters.operator);
      expect(op, `${cityId}: meters.operator "${city.meters.operator}"`).toBeDefined();
      expect(op!.defaultApps.length, `${cityId}: meter operator has no apps`).toBeGreaterThan(0);
    }
  });
});
