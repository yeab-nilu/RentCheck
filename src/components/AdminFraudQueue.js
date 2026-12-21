"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import useRequireAdmin from "@/hooks/useRequireAdmin";
import { fetchFlaggedProperties, reviewPropertyImageFlag } from "@/lib/fraudService";
import styles from "./AdminFraudQueue.module.css";

export default function AdminFraudQueue() {
  const { isChecking, loadError } = useRequireAdmin();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await fetchFlaggedProperties());
    } catch (err) {
      setError(err.message || "Could not load fraud alerts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isChecking && !loadError) load();
  }, [isChecking, loadError, load]);

  async function decide(propertyId) {
    const label = "clear this image-similarity flag";
    if (!window.confirm(`Are you sure you want to ${label}?`)) return;

    setBusyId(propertyId);
    setError("");
    try {
      await reviewPropertyImageFlag(propertyId, "clear_flag");
      setItems((current) => current.filter((item) => item.id !== propertyId));
    } catch (err) {
      setError(err.message || "The review could not be saved.");
    } finally {
      setBusyId("");
    }
  }

  if (loadError) return <main className={styles.state}>You do not have permission to view this page.</main>;
  if (isChecking || loading) return <main className={styles.state}>Loading image similarity alerts...</main>;

  return (
    <main className={styles.page}>
      <Link href="/dashboard" className={styles.back}>← Dashboard</Link>
      <header className={styles.header}>
        <div><p className={styles.eyebrow}>ADMINISTRATION / SAFETY</p><h1>Image similarity alerts</h1><p>Listings with photos that look similar to photos in another property listing.</p></div>
        <span className={styles.count}>{items.length} open {items.length === 1 ? "alert" : "alerts"}</span>
      </header>

      <div className={styles.notice}><strong>Review carefully.</strong> Similar images are a screening signal, not proof of fraud. Different photos can look alike, and edited or cropped copies may not be detected. Check the listing and supporting evidence before making a decision.</div>
      {error && <p className={styles.error}>{error}</p>}

      {items.length === 0 ? (
        <section className={styles.empty}><span>✓</span><h2>No open image alerts</h2><p>New cross-listing image matches will appear here for review.</p></section>
      ) : (
        <div className={styles.list}>
          {items.map((item) => (
            <article className={styles.card} key={item.id}>
              <div className={styles.cardHeader}><div><h2>{item.title}</h2><p>{item.neighborhood}, {item.city} · {Number(item.monthly_rent_etb).toLocaleString()} ETB / month</p></div><span className={styles.flag}>Similarity flagged</span></div>
              <div className={styles.photos}>
                {item.photos.slice(0, 4).map((photo) => <img key={photo.id} src={photo.url} alt={`Photo of ${item.title}`} />)}
              </div>
              <p className={styles.meta}>Listing ID: <code>{item.id}</code></p>
              <div className={styles.actions}>
                <button disabled={busyId === item.id} onClick={() => decide(item.id)}>Clear flag after review</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
