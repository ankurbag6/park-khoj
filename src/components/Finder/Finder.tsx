"use client";
/**
 * The main screen: gets the user's location and the city's meters, matches them
 * against the lots, and shows one of three states: finding, a problem, or the results.
 * See docs/data-design.md, section 7.
 *
 * Lots arrive as props, already merged on the server. Nothing here is city-specific.
 * The user's location never leaves the browser, except a rounded one in a report they opt into.
 */
import { useMemo } from "react";
import { lookup } from "@/lib/match";
import type { Lot, Operator, Provider } from "@/lib/types";
import { useLocation } from "@/lib/useLocation";
import { problemText } from "./display";
import styles from "./Finder.module.css";
import { ReportLink } from "./ReportLink";
import { Results } from "./Results";
import { useMeters } from "./useMeters";

export type FinderProps = {
  cityId: string;
  cityName: string;
  /** The city's open data credit line, from cities.json. */
  credit: string;
  lots: Lot[];
  /** Provider ids of the city's meter operator. */
  meterApps: string[];
  providers: Provider[];
  operators: Operator[];
};

export function Finder({ cityId, cityName, credit, lots, meterApps, providers, operators }: FinderProps) {
  const { location, retry } = useLocation();
  const meters = useMeters(cityId);

  const found = location.status === "found" ? location : undefined;
  const result = useMemo(
    () => (found && meters ? lookup(found.position, found.accuracyM, { lots, meters, meterApps, providers, operators }) : undefined),
    [found, meters, lots, meterApps, providers, operators],
  );

  return (
    <div className={styles.finder}>
      {found && result ? (
        <>
          <Results result={result} accuracyM={found.accuracyM} cityName={cityName} operators={operators} />
          <ReportLink result={result} position={found.position} />
        </>
      ) : location.status === "asking" || found ? (
        <p className={styles.status} role="status">Finding you…</p>
      ) : (
        <>
          <p className={styles.status} role="alert">{problemText(location.status)}</p>
          <button type="button" className={styles.retry} onClick={retry}>Try again</button>
        </>
      )}
      <footer className={styles.credits}>
        <p>Map data © OpenStreetMap contributors.</p>
        <p>{credit}</p>
      </footer>
    </div>
  );
}
