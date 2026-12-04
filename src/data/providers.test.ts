import { describe, expect, it } from "vitest";
import type { Provider } from "@/lib/types";
import providersJson from "./providers.json";

const providers = providersJson as Provider[];
const LINK_FIELDS = ["webUrl", "webUrlWithZone", "appUrl"] as const;

/** True when the link's host is the domain itself or one of its subdomains. */
function onDomain(url: string, domain: string): boolean {
  const host = new URL(url).hostname;
  return host === domain || host.endsWith(`.${domain}`);
}

describe("providers.json", () => {
  it("has providers with unique slug ids", () => {
    expect(providers.length).toBeGreaterThan(0);
    const ids = providers.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it.each(providers)("$id has a name and a bare domain", (p) => {
    expect(p.name.trim()).not.toBe("");
    expect(p.domain).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/);
  });

  it.each(providers)("$id links are https and on its own domain", (p) => {
    for (const field of LINK_FIELDS) {
      const url = p[field];
      if (url === undefined) continue;
      expect(url, field).toMatch(/^https:\/\//);
      expect(onDomain(url.replace("{zone}", "0"), p.domain), `${field} is not on ${p.domain}`).toBe(true);
    }
  });

  it.each(providers)("$id store links point to the App Store and Google Play", (p) => {
    if (p.ios !== undefined) expect(new URL(p.ios).hostname).toBe("apps.apple.com");
    if (p.android !== undefined) expect(new URL(p.android).hostname).toBe("play.google.com");
  });

  it("webUrlWithZone, when set, has a {zone} placeholder", () => {
    for (const p of providers) {
      if (p.webUrlWithZone !== undefined) expect(p.webUrlWithZone, p.id).toContain("{zone}");
    }
  });

  it("osmKeys are unique and look like OSM tag names", () => {
    const keys = providers.flatMap((p) => (p.osmKey ? [p.osmKey] : []));
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(key).toMatch(/^[a-z0-9_]+$/);
  });

  it("has no unknown fields", () => {
    const allowed = new Set(["id", "name", "domain", "webUrl", "webUrlWithZone", "appUrl", "ios", "android", "osmKey"]);
    for (const p of providers) {
      for (const key of Object.keys(p)) expect(allowed.has(key), `${p.id}.${key}`).toBe(true);
    }
  });
});
