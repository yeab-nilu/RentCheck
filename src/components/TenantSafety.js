import Link from "next/link";
import styles from "./TenantPages.module.css";

// Rental safety information for tenants.
export default function TenantSafety() {
  return (
    <main className={styles.page}>
      <header>
        <p className={styles.eyebrow}>RENTAL SAFETY</p>
        <h1 className={styles.title}>Rent safely with RentCheck</h1>
        <p className={styles.intro}>
          A published listing is not a guarantee. Use these checks before you visit, agree, or pay anything.
        </p>
      </header>

      <div className={styles.grid}>
        <section className={styles.panel}>
          <h2>Before you contact an advertiser</h2>
          <ul className={styles.list}>
            <li>Check the advertiser shows as a <strong>verified advertiser</strong> on the property page.</li>
            <li>Compare the rent with similar listings — a price far below the area is a warning sign.</li>
            <li>Look at every photo. The same photos appearing in several listings can mean a fake listing.</li>
            <li>Keep your conversation inside RentCheck chat so there is a record.</li>
          </ul>
        </section>

        <section className={styles.panel}>
          <h2>Before you pay anything</h2>
          <ul className={styles.list}>
            <li>Visit the property in person, or send someone you trust.</li>
            <li>Never send a deposit to hold a home you have not seen.</li>
            <li>Ask who owns the property and check the person showing it can explain their right to rent it.</li>
            <li>Get a written agreement and a receipt for every payment.</li>
            <li>Be suspicious of pressure to pay quickly, or payment to a personal account with a different name.</li>
          </ul>
        </section>

        <section className={styles.panel}>
          <h2>Protect your account</h2>
          <ul className={styles.list}>
            <li>Never share your login code. RentCheck staff will never ask for it.</li>
            <li>Do not send identity documents, bank details, or passwords in chat.</li>
            <li>If someone asks you to move the conversation off RentCheck immediately, slow down and verify first.</li>
          </ul>
        </section>

        <section className={styles.panel}>
          <h2>Something looks wrong?</h2>
          <p>
            Report fake photos, a property that does not exist, duplicate listings, impersonation,
            incorrect prices, or suspicious phone numbers. An administrator reviews every report.
          </p>
          <Link className={styles.detailsLink} href="/tenant/reports">Report a property →</Link>
        </section>
      </div>
    </main>
  );
}
