"use client";
/**
 * Fetches a city's street meters from /data/<city>/meters.geojson (built by
 * scripts/build-meters.mjs). Fetched rather than imported, so thousands of points
 * stay out of the page's JavaScript.
 *
 * Returns null while loading. If the fetch fails it returns [], so lots still match;
 * the screen just can't offer street meters.
 */
import { useEffect, useState } from "react";
import type { Meter } from "@/lib/types";

type MeterFile = {
  features: { id: string; geometry: { coordinates: [number, number] }; properties: { code: string } }[];
};

const toMeters = (file: MeterFile): Meter[] =>
  file.features.map((f) => ({ id: String(f.id), position: f.geometry.coordinates, code: f.properties.code }));

export function useMeters(cityId: string): Meter[] | null {
  const [meters, setMeters] = useState<Meter[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/data/${cityId}/meters.geojson`)
      .then((res) => (res.ok ? (res.json() as Promise<MeterFile>) : Promise.reject(new Error(String(res.status)))))
      .then(toMeters)
      .catch(() => [] as Meter[])
      .then((list) => {
        if (!cancelled) setMeters(list);
      });
    return () => {
      cancelled = true;
    };
  }, [cityId]);

  return meters;
}
