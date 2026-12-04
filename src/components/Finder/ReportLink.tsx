"use client";
/**
 * "Something wrong or missing? Tell us": a pre-filled Google Form link.
 * Hidden until the form is set up in src/lib/report.ts. The rough location is
 * only added if the user ticks the box, which starts unticked.
 */
import { useState } from "react";
import { isReportFormSet, reportUrl } from "@/lib/report";
import type { LngLat, Lookup, ReportInput } from "@/lib/types";
import styles from "./ReportLink.module.css";

type Props = { result: Lookup; position?: LngLat };

function spotOf({ match }: Lookup): ReportInput {
  if (match.kind === "lot") return { spotId: match.lot.id, spotName: match.lot.name };
  if (match.kind === "meter") return { spotId: `meter:${match.meter.id}`, spotName: `Meter ${match.meter.code}` };
  return {};
}

export function ReportLink({ result, position }: Props) {
  const [shareLocation, setShareLocation] = useState(false);
  if (!isReportFormSet()) return null;

  const href = reportUrl({ ...spotOf(result), position: shareLocation ? position : undefined });
  return (
    <div className={styles.report}>
      <a className={styles.link} href={href} target="_blank" rel="noopener noreferrer">
        Something wrong or missing? Tell us
      </a>
      {position && (
        <label className={styles.checkbox}>
          <input type="checkbox" checked={shareLocation} onChange={(e) => setShareLocation(e.target.checked)} />
          Include my rough location (about 100 m)
        </label>
      )}
    </div>
  );
}
