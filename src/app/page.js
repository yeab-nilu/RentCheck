import Link from "next/link";
import styles from "./Home.module.css";

export default function Home() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>Rent<span>Check</span></Link>
        <Link href="/login" className={styles.loginLink}>Log in / Register</Link>
      </header>

      <section className={styles.hero}>
        <div className={styles.heroContent}>
          <p className={styles.eyebrow}>RENT WITH MORE CONFIDENCE</p>
          <h1>Find, compare and verify rental homes in Ethiopia.</h1>
          <p className={styles.description}>Explore rental information, compare asking prices and learn what to check before making a decision. RentCheck helps make the rental search more informed and transparent.</p>
          <div className={styles.actions}>
            <Link href="/login" className={styles.primaryButton}>Get started</Link>
            <span className={styles.note}>A safer way to approach your next rental.</span>
          </div>
        </div>
        <div className={styles.heroMark} aria-hidden="true">R<span>C</span></div>
      </section>

      <section className={styles.features}>
        <article><span className={styles.featureNumber}>01</span><h2>Explore with clarity</h2><p>Review property details, locations and asking prices in one place.</p></article>
        <article><span className={styles.featureNumber}>02</span><h2>Check the information</h2><p>Look for verification details and listing information before proceeding.</p></article>
        <article><span className={styles.featureNumber}>03</span><h2>Make informed decisions</h2><p>Use the available information and report concerns about suspicious listings.</p></article>
      </section>
      <footer className={styles.footer}>RentCheck · Rental information you can approach with confidence.</footer>
    </main>
  );
}
