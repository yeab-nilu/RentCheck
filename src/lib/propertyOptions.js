// Fixed choices and limits for property listings, plus small display helpers.
// The database enforces the same limits (database/003_...sql).

export const PROPERTY_TYPES = [
  { value: "apartment", label: "Apartment" },
  { value: "condominium", label: "Condominium" },
  { value: "house", label: "House" },
  { value: "villa", label: "Villa" },
  { value: "studio", label: "Studio" },
  { value: "room", label: "Single room" },
];

// Only suggestions: advertisers can type any city.
export const SUGGESTED_CITIES = [
  "Addis Ababa", "Dire Dawa", "Adama", "Hawassa", "Bahir Dar", "Mekelle", "Gondar", "Jimma", "Dessie", "Harar",
];

export const PHOTO_RULES = {
  minPhotos: 3,
  maxPhotos: 10,
  maxOriginalSizeMB: 15,            // what a person may pick from their phone
  acceptedTypes: ["image/jpeg", "image/png", "image/webp"],
  maxSidePixels: 1600,              // photos are shrunk to this before upload
};

export const LISTING_STATUS_LABELS = {
  draft: "Not published (upload did not finish)",
  active: "Published",
  inactive: "Hidden",
  suspended: "Suspended by RentCheck",
  removed: "Removed by RentCheck",
};

export const AVAILABILITY_LABELS = {
  available: "Available",
  rented: "Rented",
  unavailable: "Not available",
};

export const VERIFICATION_LABELS = {
  unverified: "Not verified",
  verified: "Verified",
  flagged: "Under review",
};

export function propertyTypeLabel(value) {
  return PROPERTY_TYPES.find((type) => type.value === value)?.label ?? value;
}

export function formatRent(amount) {
  return `ETB ${Number(amount).toLocaleString("en-US", { maximumFractionDigits: 0 })} / month`;
}
