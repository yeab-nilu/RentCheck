"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import useRequireAdvertiser from "@/hooks/useRequireAdvertiser";
import { fetchMyProperties, setPropertyAvailability } from "@/lib/propertyService";
import {
  AVAILABILITY_LABELS, LISTING_STATUS_LABELS, VERIFICATION_LABELS, formatRent, propertyTypeLabel,
} from "@/lib/propertyOptions";
import styles from "./MyPropertiesList.module.css";

// The advertiser's own properties.
export default function MyPropertiesList() {
  const { user, isChecking, loadError } = useRequireAdvertiser();
  const [properties, setProperties] = useState(null);
  const [listError, setListError] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);

  useEffect(() => {
    if (!user || isChecking) return;
    fetchMyProperties(user.id).then(setProperties).catch(setListError);
  }, [user, isChecking]);

  async function toggleAvailability(property) {
    const next = property.availability_status === "available" ? "rented" : "available";
    setUpdatingId(property.id); setListError(null);
    try {
      await setPropertyAvailability(property.id, next);
      setProperties((current) => current.map((item) => item.id === property.id ? { ...item, availability_status: next } : item));
    } catch (err) { setListError(err); }
    finally { setUpdatingId(null); }
  }

  const error = loadError || listError;
  if (error) return <p style={{ padding: 24 }}>We could not load your properties: {error.message}</p>;
  if (isChecking || !properties) return <p style={{ padding: 24 }}>Loading...</p>;

  return (
    <main className={styles.wrap}>
      <Link href="/dashboard" className={styles.back}>&larr; Dashboard</Link>
      <div className={styles.header}>
        <h1 className={styles.title}>My properties</h1>
        <Link href="/my-properties/new" className={styles.addLink}>Add a property</Link>
      </div>

      {properties.length === 0 ? (
        <p className={styles.empty}>You have not added any property yet.</p>
      ) : (
        <ul className={styles.list}>
          {properties.map((property) => (
            <li key={property.id} className={styles.card}>
              {property.coverPhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className={styles.cover} src={property.coverPhotoUrl} alt={`Cover of ${property.title}`} />
              ) : (
                <div className={styles.coverEmpty}>No photo</div>
              )}
              <div className={styles.body}>
                <h2 className={styles.name}>{property.title}</h2>
                <p className={styles.rent}>{formatRent(property.monthly_rent_etb)}</p>
                <p className={styles.meta}>
                  {propertyTypeLabel(property.property_type)} · {property.bedrooms} bed · {property.bathrooms} bath · {property.neighborhood}, {property.city}
                </p>
                <div className={styles.badges}>
                  <span className={`${styles.badge} ${badgeClass(property.listing_status, styles)}`}>
                    {LISTING_STATUS_LABELS[property.listing_status]}
                  </span>
                  <span className={styles.badge}>{AVAILABILITY_LABELS[property.availability_status]}</span>
                  <span className={`${styles.badge} ${property.verification_status === "verified" ? styles.badgeGood : ""}`}>
                    {VERIFICATION_LABELS[property.verification_status]}
                  </span>
                </div>
                <div className={styles.actions}>
                  <Link href={`/my-properties/${property.id}/edit`} className={styles.editLink}>Edit details</Link>
                  <button type="button" className={styles.availabilityButton} disabled={updatingId === property.id} onClick={() => toggleAvailability(property)}>
                    {updatingId === property.id ? "Updating..." : property.availability_status === "available" ? "Mark as occupied" : "Mark as available"}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function badgeClass(listingStatus, styles) {
  if (listingStatus === "active") return styles.badgeGood;
  if (listingStatus === "draft" || listingStatus === "inactive") return styles.badgeWarn;
  return styles.badgeBad;
}
