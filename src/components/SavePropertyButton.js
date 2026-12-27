"use client";

import { useEffect, useState } from "react";
import { removeSavedProperty, saveProperty } from "@/lib/savedPropertyService";

// Heart toggle for saving a property. Only rendered for a signed-in
// tenant; guests never see a login prompt on property pages.
export default function SavePropertyButton({ tenantId, propertyId, initialSaved = false, className, onChange }) {
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // The saved list may finish loading after the card first renders.
  useEffect(() => { setSaved(initialSaved); }, [initialSaved]);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (saved) await removeSavedProperty(tenantId, propertyId);
      else await saveProperty(tenantId, propertyId);
      const next = !saved;
      setSaved(next);
      onChange?.(next);
    } catch (err) {
      setError(err.message || "Could not update your saved properties.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={toggle}
        disabled={busy}
        aria-pressed={saved}
      >
        {busy ? "Saving..." : saved ? "♥ Saved" : "♡ Save property"}
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  );
}
