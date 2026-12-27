"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import useRequireAdvertiser from "@/hooks/useRequireAdvertiser";
import { supabase } from "@/lib/supabaseClient";
import { updateMyProperty } from "@/lib/propertyService";
import { PROPERTY_TYPES, SUGGESTED_CITIES } from "@/lib/propertyOptions";
import { validatePropertyForm } from "@/lib/validatePropertyForm";
import AmenitiesPicker from "./AmenitiesPicker";
import styles from "./AddPropertyForm.module.css";

export default function EditPropertyForm() {
  const { id } = useParams();
  const router = useRouter();
  const { user, isChecking, loadError } = useRequireAdvertiser();
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user || isChecking || !id) return;
    supabase.from("properties").select("*").eq("id", id).eq("advertiser_id", user.id).single()
      .then(({ data, error: fetchError }) => {
        if (fetchError) { setError(fetchError.message); return; }
        setForm({ title: data.title, propertyType: data.property_type, city: data.city, neighborhood: data.neighborhood, monthlyRent: String(data.monthly_rent_etb), bedrooms: String(data.bedrooms), bathrooms: String(data.bathrooms), sizeSqm: data.size_sqm == null ? "" : String(data.size_sqm), furnished: data.furnished, amenities: data.amenities || [], description: data.description, availabilityStatus: data.availability_status });
      });
  }, [user, isChecking, id]);

  const setField = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.type === "checkbox" ? event.target.checked : event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    const problem = validatePropertyForm(form, 3);
    if (problem) { setError(problem); return; }
    setSaving(true); setError("");
    try { await updateMyProperty(id, form); router.replace("/my-properties"); }
    catch (err) { setError(err.message || "Could not update property."); setSaving(false); }
  }

  if (loadError) return <p className={styles.wrap}>Could not load account: {loadError.message}</p>;
  if (isChecking || !form) return <p className={styles.wrap}>{error || "Loading property..."}</p>;
  return (
    <main className={styles.wrap}>
      <form className={styles.card} onSubmit={handleSubmit}>
        <h1 className={styles.title}>Edit property</h1>
        <p className={styles.hint}>Update the listing details and whether the home is available for rent.</p>
        <label className={styles.label} htmlFor="title">Title</label><input id="title" className={styles.input} value={form.title} onChange={setField("title")} maxLength={100} required />
        <label className={styles.label} htmlFor="propertyType">Property type</label><select id="propertyType" className={styles.select} value={form.propertyType} onChange={setField("propertyType")}>{PROPERTY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
        <div className={styles.row}><div><label className={styles.label} htmlFor="city">City</label><input id="city" className={styles.input} list="edit-cities" value={form.city} onChange={setField("city")} required /><datalist id="edit-cities">{SUGGESTED_CITIES.map((c) => <option key={c} value={c} />)}</datalist></div><div><label className={styles.label} htmlFor="neighborhood">Neighborhood</label><input id="neighborhood" className={styles.input} value={form.neighborhood} onChange={setField("neighborhood")} required /></div></div>
        <label className={styles.label} htmlFor="monthlyRent">Monthly rent (ETB)</label><input id="monthlyRent" className={styles.input} type="number" min="1" value={form.monthlyRent} onChange={setField("monthlyRent")} required />
        <div className={styles.row}><div><label className={styles.label} htmlFor="bedrooms">Bedrooms</label><input id="bedrooms" className={styles.input} type="number" min="0" max="20" value={form.bedrooms} onChange={setField("bedrooms")} required /></div><div><label className={styles.label} htmlFor="bathrooms">Bathrooms</label><input id="bathrooms" className={styles.input} type="number" min="0" max="20" value={form.bathrooms} onChange={setField("bathrooms")} required /></div></div>
        <label className={styles.label} htmlFor="sizeSqm">Size in square metres (optional)</label><input id="sizeSqm" className={styles.input} type="number" min="5" value={form.sizeSqm} onChange={setField("sizeSqm")} />
        <label className={styles.checkboxRow}><input type="checkbox" checked={form.furnished} onChange={setField("furnished")} /> Furnished</label>
        <AmenitiesPicker styles={styles} value={form.amenities} onChange={(amenities) => setForm((current) => ({ ...current, amenities }))} />
        <label className={styles.label} htmlFor="description">Description</label><textarea id="description" className={styles.textarea} value={form.description} onChange={setField("description")} maxLength={2000} required />
        <label className={styles.label} htmlFor="availabilityStatus">Availability</label><select id="availabilityStatus" className={styles.select} value={form.availabilityStatus} onChange={setField("availabilityStatus")}><option value="available">Available — show in house search</option><option value="rented">Occupied — hide from house search</option></select>
        <button className={styles.button} disabled={saving}>{saving ? "Saving..." : "Save changes"}</button>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </form>
    </main>
  );
}
