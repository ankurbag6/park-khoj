/**
 * The "Pick your spot" list: the nearest meter plus the nearest lots, from lookup().
 * Each row opens (native <details>, no JavaScript state) to show that spot's apps.
 * When there is nothing nearby, it says so and shows the `empty` slot (which city is covered, the report link).
 */
import type { ReactNode } from "react";
import type { Spot } from "@/lib/types";
import { ProviderCard } from "./ProviderCard";
import styles from "./SpotList.module.css";

type Props = {
  spots: Spot[];
  /** Shown under the "Not mapped yet" note when the list is empty, e.g. the report link. */
  empty?: ReactNode;
};

/** "here", "40 m" (to the nearest 10 m) or "1.2 km". */
export function formatDistance(metres: number): string {
  if (metres < 5) return "here";
  if (metres < 995) return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
  return `${(metres / 1000).toFixed(1)} km`;
}

/** "PayByPhone, HotSpot" or "Apps not known yet". */
export function appsSummary(spot: Spot): string {
  return spot.apps.length ? spot.apps.map((a) => a.provider.name).join(", ") : "Apps not known yet";
}

export const zoneLabel = (spot: Spot) => (spot.kind === "meter" ? "Pay code" : "Location");

export function SpotList({ spots, empty }: Props) {
  if (spots.length === 0) {
    return (
      <div className={styles.empty}>
        <p>Not mapped yet: no parking we know of within 1 km.</p>
        {empty}
      </div>
    );
  }

  return (
    <ul className={styles.list}>
      {spots.map((spot) => (
        <li key={spot.id}>
          <details className={styles.spot}>
            <summary className={styles.summary}>
              <span className={styles.title}>
                <span className={styles.name}>{spot.name}</span>
                <span className={styles.apps}>{appsSummary(spot)}</span>
              </span>
              <span className={styles.distance}>{formatDistance(spot.distanceM)}</span>
            </summary>
            {spot.apps.length > 0 ? (
              <div className={styles.cards}>
                {spot.apps.map((app) => (
                  <ProviderCard key={app.provider.id} app={app} zoneLabel={zoneLabel(spot)} />
                ))}
              </div>
            ) : (
              <p className={styles.unknown}>We don&apos;t know which apps work here yet. Check the sign.</p>
            )}
          </details>
        </li>
      ))}
    </ul>
  );
}
