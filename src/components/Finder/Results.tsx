/** The screen once we know where the user is: accuracy, then the match and/or the "pick your spot" list. */
import { SpotList } from "@/components/SpotList";
import type { Lookup, Operator } from "@/lib/types";
import { listTitle, sections } from "./display";
import { MatchCard, NotMapped } from "./MatchCard";
import styles from "./Results.module.css";

type Props = { result: Lookup; accuracyM: number; cityName: string; operators: Operator[] };

export function Results({ result, accuracyM, cityName, operators }: Props) {
  const show = sections(result.accuracy, result.match, result.nearby.length);
  return (
    <>
      <p className={styles.accuracy}>
        Accurate to about {Math.round(accuracyM)} m
        {result.accuracy === "poor" && ". That's too rough to say which spot you're at."}
      </p>
      {show.unmapped && <NotMapped cityName={cityName} />}
      {show.match && <MatchCard match={result.match} operators={operators} />}
      {show.list && (
        <section className={styles.list}>
          <h2 className={styles.listTitle}>{listTitle(show.match, result.match)}</h2>
          <SpotList spots={result.nearby} />
        </section>
      )}
    </>
  );
}
