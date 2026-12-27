"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { fetchAdvertiserInfo, fetchPriceInsight, fetchPublishedProperty } from "@/lib/propertyService";
import { fetchSavedPropertyIds } from "@/lib/savedPropertyService";
import SavePropertyButton from "./SavePropertyButton";
import { startPropertyConversation } from "@/lib/propertyChatService";
import useAccountIdentity from "@/hooks/useAccountIdentity";
import { dashboardPathFor } from "@/lib/roleDashboard";
import { amenityLabel, formatRent, propertyTypeLabel } from "@/lib/propertyOptions";
import styles from "./PropertyDetails.module.css";

export default function PropertyDetails() {
  const params = useParams();
  const router = useRouter();
  const propertyId = params.id;
  const [property, setProperty] = useState(null);
  const [insight, setInsight] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activePhoto, setActivePhoto] = useState(0);
  const identity = useAccountIdentity();
  const [messageError, setMessageError] = useState("");
  const [isStartingConversation, setIsStartingConversation] = useState(false);
  const [advertiser, setAdvertiser] = useState(null);
  const [isSaved, setIsSaved] = useState(false);

  // No login prompt on property pages: guests simply see that messaging
  // needs a renter account, and a remembered account is shown as-is when
  // returning here. Messaging itself still needs a live session.
  const roles = identity.account?.roles || [];
  const messageState = identity.status === "checking"
    ? "checking"
    : identity.status === "guest"
      ? "guest"
      : !identity.hasSession
        ? "fallback"
        : roles.includes("tenant") && !roles.includes("admin")
          ? "tenant"
          : identity.account
            ? "other"
            : "error";
  const accountFirstName = identity.account?.profile?.full_name?.trim()?.split(/\s+/)[0];

  async function handleStartConversation() {
    if (messageState !== "tenant" || isStartingConversation) return;
    setIsStartingConversation(true);
    setMessageError("");
    try {
      const conversationId = await startPropertyConversation(property.id);
      router.push(`/messages/${conversationId}`);
    } catch (startError) {
      setMessageError(startError.message || "Could not start a conversation.");
    } finally {
      setIsStartingConversation(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const result = await fetchPublishedProperty(propertyId);
        if (!result) {
          if (!cancelled) setError("This property is unavailable or is no longer published.");
          return;
        }
        const priceResult = await fetchPriceInsight(propertyId).catch(() => null);
        fetchAdvertiserInfo(propertyId).then((info) => { if (!cancelled) setAdvertiser(info); }).catch(() => {});
        if (!cancelled) {
          setProperty(result);
          setInsight(priceResult);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || "Could not load this property.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (propertyId) load();
    return () => { cancelled = true; };
  }, [propertyId]);

  const canSave = identity.hasSession && roles.includes("tenant");
  useEffect(() => {
    if (!canSave || !propertyId) return;
    fetchSavedPropertyIds()
      .then((ids) => setIsSaved(ids.has(propertyId)))
      .catch(() => {});
  }, [canSave, propertyId]);

  if (loading) return <main className={styles.state}>Loading property...</main>;
  if (error || !property) return <main className={styles.state}><p>{error || "Property not found."}</p><Link href="/properties">Browse properties</Link></main>;

  const currentPhoto = property.photos[activePhoto];

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/properties" className={styles.brand}>Rent<span>Check</span></Link>
        <div className={styles.headerActions}>
          {identity.status === "authenticated" && (
            <Link href={dashboardPathFor(identity.account)} className={styles.accountLink}>
              <span className={styles.avatar} aria-hidden="true">{(accountFirstName || "R").charAt(0).toUpperCase()}</span>
              {accountFirstName || "My dashboard"}
            </Link>
          )}
          <Link href={dashboardPathFor(identity.account)} className={styles.backLink}>← Back to dashboard</Link>
        </div>
      </header>

      <div className={styles.layout}>
        <section>
          <div className={styles.gallery}>
            {currentPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className={styles.mainPhoto} src={currentPhoto.url} alt={property.title} />
            ) : <div className={styles.noPhoto}>No photos available</div>}
          </div>
          {property.photos.length > 1 && (
            <div className={styles.thumbnails}>
              {property.photos.map((photo, index) => (
                <button key={photo.id} className={activePhoto === index ? styles.selectedThumb : styles.thumb}
                        onClick={() => setActivePhoto(index)} aria-label={`Show photo ${index + 1}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt="" />
                </button>
              ))}
            </div>
          )}

          <div className={styles.contentCard}>
            <div className={styles.titleRow}>
              <div>
                <p className={styles.eyebrow}>{propertyTypeLabel(property.property_type)}</p>
                <h1>{property.title}</h1>
                <p className={styles.location}>{property.neighborhood}, {property.city}</p>
              </div>
              <span className={property.verification_status === "verified" ? styles.verified : styles.unverified}>
                {property.verification_status === "verified" ? "Verified" : "Not verified"}
              </span>
            </div>
            <strong className={styles.rent}>{formatRent(property.monthly_rent_etb)}</strong>
            <div className={styles.facts}>
              <span>{property.bedrooms} bedrooms</span>
              <span>{property.bathrooms} bathrooms</span>
              {property.size_sqm && <span>{property.size_sqm} m²</span>}
              <span>{property.furnished ? "Furnished" : "Unfurnished"}</span>
            </div>
            <h2>About this property</h2>
            <p className={styles.description}>{property.description}</p>
            <h2>Amenities</h2>
            {property.amenities?.length > 0 ? (
              <ul className={styles.amenities}>
                {property.amenities.map((amenity) => <li key={amenity}>{amenityLabel(amenity)}</li>)}
              </ul>
            ) : (
              <p className={styles.description}>The advertiser has not listed amenities for this property.</p>
            )}
          </div>
        </section>

        <aside className={styles.sidebar}>
          <div className={styles.infoCard}>
            <h2>Advertiser</h2>
            {advertiser ? (
              <>
                <div className={styles.statusLine}><span>Name</span><strong>{advertiser.display_name}</strong></div>
                {advertiser.advertiser_type && (
                  <div className={styles.statusLine}><span>Type</span><strong>{advertiser.advertiser_type === "owner" ? "Property owner" : "Agent"}</strong></div>
                )}
                <div className={styles.statusLine}>
                  <span>Identity</span>
                  <strong>{advertiser.identity_verified ? "✓ Verified advertiser" : "Not verified"}</strong>
                </div>
              </>
            ) : (
              <p className={styles.notice}>Advertiser information is unavailable for this listing.</p>
            )}
            {canSave && (
              <SavePropertyButton
                tenantId={identity.user.id}
                propertyId={property.id}
                initialSaved={isSaved}
                className={styles.saveButton}
              />
            )}
          </div>

          <div className={styles.infoCard}>
            <h2>Contact advertiser</h2>
            <p className={styles.notice}>
              RentCheck administrators may review messages for safety and support. Do not send payment details or personal documents in chat.
            </p>
            {messageState === "tenant" ? (
              <button
                type="button"
                className={styles.messageAdvertiser}
                onClick={handleStartConversation}
                disabled={isStartingConversation}
              >
                {isStartingConversation ? "Opening conversation..." : "Message advertiser"}
              </button>
            ) : messageState === "checking" ? (
              <p className={styles.notice}>Checking your account...</p>
            ) : messageState === "other" || messageState === "guest" || messageState === "fallback" ? (
              <p className={styles.notice}>A renter account is required to message an advertiser.</p>
            ) : null}
            {(messageError || identity.error) && (
              <p className={styles.messageError} role="alert">{messageError || identity.error}</p>
            )}
          </div>

          <div className={styles.infoCard}>
            <h2>RentCheck information</h2>
            <p className={styles.notice}>Concerned about this listing? <Link href={`/tenant/reports?propertyId=${property.id}`}>Submit a report</Link>.</p>
            <p className={styles.notice}>Property ID: <code>{property.id}</code></p>
            <p className={styles.notice}>A published listing is not automatically a verified landlord or property. Check the details and meet safely before making any payment.</p>
            <div className={styles.statusLine}>
              <span>Listing status</span><strong>Published</strong>
            </div>
            <div className={styles.statusLine}>
              <span>Availability</span><strong>{property.availability_status === "available" ? "Available" : "Occupied"}</strong>
            </div>
            <div className={styles.statusLine}>
              <span>Verification</span><strong>{property.verification_status === "verified" ? "Verified" : "Not verified"}</strong>
            </div>
          </div>

          <div className={styles.infoCard}>
            <h2>Local rent comparison</h2>
            {insight ? (
              <>
                <p className={styles.notice}>Based on {insight.similar_count} similar published listings in the {insight.scope}.</p>
                <div className={styles.statusLine}><span>Median rent</span><strong>{formatRent(insight.median_rent)}</strong></div>
                <div className={styles.statusLine}><span>Observed range</span><strong>ETB {Number(insight.min_rent).toLocaleString()} – {Number(insight.max_rent).toLocaleString()}</strong></div>
              </>
            ) : (
              <p className={styles.notice}>There are not enough similar published listings yet to provide a reliable comparison.</p>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
