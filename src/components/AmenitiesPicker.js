"use client";

import { AMENITIES } from "@/lib/propertyOptions";

// Checkbox group used by the add/edit property forms so tenants can
// see real amenities on the detail page.
export default function AmenitiesPicker({ value = [], onChange, styles }) {
  function toggle(amenityValue) {
    onChange(
      value.includes(amenityValue)
        ? value.filter((item) => item !== amenityValue)
        : [...value, amenityValue]
    );
  }

  return (
    <fieldset className={styles.amenitiesFieldset}>
      <legend className={styles.label}>Amenities</legend>
      <div className={styles.amenitiesGrid}>
        {AMENITIES.map((amenity) => (
          <label key={amenity.value} className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={value.includes(amenity.value)}
              onChange={() => toggle(amenity.value)}
            />{" "}
            {amenity.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
