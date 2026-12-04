/** The single best answer for where the user is standing: a lot, a meter, or nothing. */
import { ProviderCard } from "@/components/ProviderCard";
import type { Match, Operator } from "@/lib/types";
import { lotTitle, sourceText } from "./display";
import styles from "./MatchCard.module.css";

type Props = { match: Match; operators: Operator[] };

export function MatchCard({ match, operators }: Props) {
  if (match.kind === "none") {
    return (
      <section className={styles.match}>
        <h2 className={styles.title}>No parking found right here</h2>
        <p className={styles.detail}>If you&apos;re parked nearby, pick your spot below.</p>
      </section>
    );
  }

  const isLot = match.kind === "lot";
  const title = isLot ? lotTitle(match.lot, operators) : "Street meter";
  const detail = isLot ? sourceText(match.lot, operators) : `City meter, ${Math.round(match.distanceM)} m away`;

  return (
    <section className={styles.match}>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.detail}>{detail}</p>
      {match.apps.length > 0 ? (
        <div className={styles.cards}>
          {match.apps.map((app) => (
            <ProviderCard key={app.provider.id} app={app} zoneLabel={isLot ? "Location" : "Pay code"} />
          ))}
        </div>
      ) : (
        <p>We don&apos;t know which apps work here yet. Check the sign.</p>
      )}
    </section>
  );
}

/** Shown instead of a match and list when there's nothing known within 1 km. */
export function NotMapped({ cityName }: { cityName: string }) {
  return (
    <section className={styles.match}>
      <h2 className={styles.title}>Not mapped yet</h2>
      <p className={styles.detail}>We don&apos;t know of any parking within 1 km. ParkKhoj covers {cityName} for now.</p>
    </section>
  );
}
