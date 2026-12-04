/**
 * Home page (Server Component). Reads the city's data files, merges the lots, and hands
 * everything to <Finder />, which runs in the browser.
 *
 * Only module imports and synchronous file reads happen here, so with cacheComponents
 * the whole page is prerendered at build time (node_modules/next/dist/docs/app/getting-started/caching.md).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Finder } from "@/components/Finder";
import cities from "@/data/cities.json";
import operatorsJson from "@/data/operators.json";
import providersJson from "@/data/providers.json";
import { mergeLots, type LotOverride, type OsmLots } from "@/lib/lots";
import type { Operator, Provider } from "@/lib/types";
import styles from "./page.module.css";

/** V1 ships one city. Its settings live in cities.json; only the choice is made here. */
const CITY_ID = "vancouver" satisfies keyof typeof cities;

const readJson = <T,>(...parts: string[]): T =>
  JSON.parse(readFileSync(join(process.cwd(), "src", "data", ...parts), "utf-8")) as T;

export default function Home() {
  const city = cities[CITY_ID];
  const providers = providersJson as Provider[];
  const operators = operatorsJson as Operator[];
  const lots = mergeLots({
    osm: readJson<OsmLots>(CITY_ID, "lots.osm.geojson"),
    overrides: readJson<LotOverride[]>(CITY_ID, "lots-overrides.json"),
    operators,
    providers,
  });
  const meterApps = operators.find((o) => o.id === city.meters.operator)?.defaultApps ?? [];

  return (
    <main className={styles.main}>
      <header className={styles.header}>
        <p className={styles.brand}>ParkKhoj</p>
        <h1 className={styles.hero}>Park first. We&apos;ll find the app.</h1>
        <p className={styles.subtitle}>Which parking app works here?</p>
      </header>
      <Finder
        cityId={CITY_ID}
        cityName={city.name}
        credit={city.meters.credit}
        lots={lots}
        meterApps={meterApps}
        providers={providers}
        operators={operators}
      />
    </main>
  );
}
