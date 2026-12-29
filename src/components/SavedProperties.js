"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import useRequireLogin from "@/hooks/useRequireLogin";
import { fetchSavedProperties } from "@/lib/savedPropertyService";
import { formatRent, propertyTypeLabel } from "@/lib/propertyOptions";
import SavePropertyButton from "./SavePropertyButton";
import styles from "./TenantPages.module.css";

export default function SavedProperties() {
  const { user, isCheckingLogin } = useRequireLogin();
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setProperties(await fetchSavedProperties());
    } catch (err) {
      setError(err.message || "Could not load your saved properties.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (user) load(); }, [user, load]);

  if (isCheckingLogin || loading) return <main className={styles.page}>Loading your saved properties...</main>;

  return (
    <main className={styles.page}>
      <header>
        <p className={styles.eyebrow}>YOUR SHORTLIST</p>
        <h1 className={styles.title}>Saved properties</h1>
        <p className={styles.intro}>Homes you saved while browsing. Removing one here only removes it from your list.</p>
      </header>

      {error && <p className={styles.error} role="alert">{error}</p>}
      {!error && properties.length === 0 && (
        <div className={styles.empty}>
          <h2>No saved properties yet</h2>
          <p>Tap “Save property” on any listing and it will appear here.</p>
          <Link className={styles.detailsLink} href="/tenant/properties">Browse properties →</Link>
        </div>
      )}

      <div className={styles.cards}>
        {properties.map((property) => {
          const available = property.listing_status === "active" && property.availability_status === "available";
          return (
            <article className={styles.card} key={property.id}>
              {property.coverPhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={property.coverPhotoUrl} alt={property.title} />
              ) : <div className={styles.noPhoto}>Photo unavailable</div>}
              <div className={styles.cardBody}>
                <span className={`${styles.status} ${available ? "" : styles.statusUnavailable}`}>
                  {available ? "Available" : "No longer available"}
                </span>
                <h3><Link href={`/properties/${property.id}`}>{property.title}</Link></h3>
                <p className={styles.meta}>{propertyTypeLabel(property.property_type)} · {property.neighborhood}, {property.city}</p>
                <strong className={styles.rent}>{formatRent(property.monthly_rent_etb)}</strong>
                <p className={styles.meta}>{property.bedrooms} bed · {property.bathrooms} bath</p>
                <div className={styles.cardActions}>
                  <Link className={styles.detailsLink} href={`/properties/${property.id}`}>View details →</Link>
                  <SavePropertyButton
                    tenantId={user.id}
                    propertyId={property.id}
                    initialSaved
                    className={styles.saveButton}
                    onChange={(saved) => { if (!saved) load(); }}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </main>
  );
}
