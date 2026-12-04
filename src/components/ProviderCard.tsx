/**
 * One parking app that works at a spot: its name, the zone or pay code to enter,
 * and a button for each link we have. Every link shows the provider's real domain
 * before the user leaves ParkKhoj, and opens in a new tab without a referrer.
 */
import type { ResolvedApp } from "@/lib/types";
import styles from "./ProviderCard.module.css";

type Props = {
  app: ResolvedApp;
  /** What the zone is called here: "Pay code" for a meter, "Location" for a lot. */
  zoneLabel: string;
};

type Link = { label: string; href: string };

/** Fills {zone} in a zone-specific checkout link; falls back to the plain web page. */
function webLink({ provider, zone }: ResolvedApp): string | undefined {
  if (zone && provider.webUrlWithZone) return provider.webUrlWithZone.replace("{zone}", encodeURIComponent(zone));
  return provider.webUrl;
}

function links(app: ResolvedApp): Link[] {
  const { provider } = app;
  const all: (Link | undefined)[] = [
    webLink(app) ? { label: "Pay on the web", href: webLink(app)! } : undefined,
    provider.appUrl ? { label: "Open app", href: provider.appUrl } : undefined,
    provider.ios ? { label: "App Store", href: provider.ios } : undefined,
    provider.android ? { label: "Google Play", href: provider.android } : undefined,
  ];
  return all.filter((l): l is Link => l !== undefined);
}

const hostOf = (href: string) => {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
};

export function ProviderCard({ app, zoneLabel }: Props) {
  const { provider, zone } = app;
  return (
    <article className={styles.card} aria-label={provider.name}>
      <header className={styles.header}>
        <h3 className={styles.name}>{provider.name}</h3>
        {zone && (
          <p className={styles.zone}>
            {zoneLabel} <strong className={styles.code}>{zone}</strong>
          </p>
        )}
      </header>
      <ul className={styles.links}>
        {links(app).map((link, i) => (
          <li key={link.label}>
            <a
              className={i === 0 ? `${styles.button} ${styles.primary}` : styles.button}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>{link.label}</span>
              <span className={styles.domain}>→ {hostOf(link.href)}</span>
            </a>
          </li>
        ))}
      </ul>
    </article>
  );
}
