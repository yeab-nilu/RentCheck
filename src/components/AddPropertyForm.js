"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useRequireAdvertiser from "@/hooks/useRequireAdvertiser";
import { createPropertyListing } from "@/lib/propertyService";
import { validatePropertyForm } from "@/lib/validatePropertyForm";
import { PROPERTY_TYPES, SUGGESTED_CITIES } from "@/lib/propertyOptions";
import PhotoPicker from "./PhotoPicker";
import AmenitiesPicker from "./AmenitiesPicker";
import styles from "./AddPropertyForm.module.css";

const EMPTY_FORM = {
  title: "", propertyType: "", city: "Addis Ababa", neighborhood: "",
  monthlyRent: "", bedrooms: "", bathrooms: "", sizeSqm: "", furnished: false, amenities: [], description: "",
};

// The page where an advertiser adds a rental property with photos.
export default function AddPropertyForm() {
  const router = useRouter();
  const { user, account, isChecking, loadError } = useRequireAdvertiser();
  const [form, setForm] = useState(EMPTY_FORM);
  const [photos, setPhotos] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [progressMessage, setProgressMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const setField = (name) => (event) =>
    setForm({ ...form, [name]: event.target.type === "checkbox" ? event.target.checked : event.target.value });
  const isAdvertiserVerified = account?.advertiserProfile?.verification_status === "verified";

  async function handleSubmit(event) {
    event.preventDefault();
    const problem = validatePropertyForm(form, photos.length);
    if (problem) { setErrorMessage(problem); return; }

    setErrorMessage("");
    setIsSaving(true);
    try {
      await createPropertyListing({ userId: user.id, form, photos, onProgress: setProgressMessage });
      router.replace("/my-properties");
    } catch (error) {
      setErrorMessage(`We could not save the property. ${error.message || ""}`.trim());
      setIsSaving(false);
      setProgressMessage("");
    }
  }

  if (loadError) return <p style={{ padding: 24 }}>We could not load your account: {loadError.message}</p>;
  if (isChecking) return <p style={{ padding: 24 }}>Loading...</p>;

  return (
    <main className={styles.wrap}>
      <Link href="/my-properties" className={styles.back}>&larr; My properties</Link>
      <form className={styles.card} onSubmit={handleSubmit}>
        <h1 className={styles.title}>Add a property</h1>
        <p className={styles.hint}>Tell tenants what is really on offer. Accurate listings get more trust.</p>
        {!isAdvertiserVerified && (
          <p className={styles.notice}>
            Your identity must be verified before listings can be published. This property will be saved as a private draft.
            {" "}<Link href="/verification">Complete advertiser verification</Link>
          </p>
        )}

        <label className={styles.label} htmlFor="title">Title</label>
        <input id="title" className={styles.input} value={form.title} onChange={setField("title")}
               maxLength={100} placeholder="e.g. 2 bedroom apartment near Bole Medhanialem" />

        <label className={styles.label} htmlFor="propertyType">Property type</label>
        <select id="propertyType" className={styles.select} value={form.propertyType} onChange={setField("propertyType")}>
          <option value="">Choose...</option>
          {PROPERTY_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>

        <div className={styles.row}>
          <div>
            <label className={styles.label} htmlFor="city">City</label>
            <input id="city" className={styles.input} list="city-suggestions" value={form.city}
                   onChange={setField("city")} maxLength={60} />
            <datalist id="city-suggestions">
              {SUGGESTED_CITIES.map((city) => <option key={city} value={city} />)}
            </datalist>
          </div>
          <div>
            <label className={styles.label} htmlFor="neighborhood">Neighborhood</label>
            <input id="neighborhood" className={styles.input} value={form.neighborhood}
                   onChange={setField("neighborhood")} maxLength={80} placeholder="e.g. Bole" />
          </div>
        </div>

        <label className={styles.label} htmlFor="monthlyRent">Monthly rent (ETB)</label>
        <input id="monthlyRent" className={styles.input} type="number" inputMode="numeric" min="1"
               value={form.monthlyRent} onChange={setField("monthlyRent")} placeholder="e.g. 25000" />

        <div className={styles.row}>
          <div>
            <label className={styles.label} htmlFor="bedrooms">Bedrooms</label>
            <input id="bedrooms" className={styles.input} type="number" inputMode="numeric" min="0" max="20"
                   value={form.bedrooms} onChange={setField("bedrooms")} />
          </div>
          <div>
            <label className={styles.label} htmlFor="bathrooms">Bathrooms</label>
            <input id="bathrooms" className={styles.input} type="number" inputMode="numeric" min="0" max="20"
                   value={form.bathrooms} onChange={setField("bathrooms")} />
          </div>
        </div>

        <label className={styles.label} htmlFor="sizeSqm">Size in square metres (optional)</label>
        <input id="sizeSqm" className={styles.input} type="number" inputMode="numeric" min="5"
               value={form.sizeSqm} onChange={setField("sizeSqm")} />

        <label className={styles.checkboxRow}>
          <input type="checkbox" checked={form.furnished} onChange={setField("furnished")} />
          Furnished
        </label>
        <AmenitiesPicker styles={styles} value={form.amenities} onChange={(amenities) => setForm({ ...form, amenities })} />

        <label className={styles.label} htmlFor="description">Description</label>
        <textarea id="description" className={styles.textarea} value={form.description}
                  onChange={setField("description")} maxLength={2000}
                  placeholder="Floor, parking, water and electricity, nearby services, rules, what is included..." />
        <div className={styles.counter}>{form.description.length}/2000</div>

        <label className={styles.label}>Photos</label>
        <PhotoPicker photos={photos} onPhotosChange={setPhotos} disabled={isSaving} />

        <button className={styles.button} disabled={isSaving}>
          {isSaving ? "Please wait..." : isAdvertiserVerified ? "Publish property" : "Save private draft"}
        </button>
        {progressMessage && <p className={styles.progress}>{progressMessage}</p>}
        {errorMessage && <p className={styles.error} role="alert">{errorMessage}</p>}
      </form>
    </main>
  );
}
