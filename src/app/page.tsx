import styles from "./page.module.css";

export default function Home() {
  return (
    <main className={styles.main}>
      <p className={styles.brand}>ParkKhoj</p>
      <h1 className={styles.hero}>Park first. We&apos;ll find the app.</h1>
      <p className={styles.subtitle}>Which parking app works here?</p>
      <p className={styles.note}>Coming soon to Vancouver.</p>
    </main>
  );
}
