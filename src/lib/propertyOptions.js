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

export const AMENITIES = [
  { value: "parking", label: "Parking" },
  { value: "security_guard", label: "Security guard" },
  { value: "generator", label: "Generator" },
  { value: "water_supply", label: "Reliable water supply" },
  { value: "elevator", label: "Elevator" },
  { value: "balcony", label: "Balcony" },
  { value: "garden", label: "Garden" },
  { value: "internet", label: "Internet" },
  { value: "kitchen", label: "Kitchen" },
  { value: "laundry", label: "Laundry" },
  { value: "air_conditioning", label: "Air conditioning" },
  { value: "furnished_kitchen", label: "Furnished kitchen" },
];

export function amenityLabel(value) {
  return AMENITIES.find((amenity) => amenity.value === value)?.label ?? value;
}

export const PROPERTY_SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "price_low", label: "Price: low to high" },
  { value: "price_high", label: "Price: high to low" },
];

// Maps a sort choice to the database column/direction. Unknown values
// fall back to newest, so a bad query parameter can never break search.
export function propertySortOrder(sort) {
  if (sort === "price_low") return { column: "monthly_rent_etb", ascending: true };
  if (sort === "price_high") return { column: "monthly_rent_etb", ascending: false };
  return { column: "created_at", ascending: false };
}

export function propertyTypeLabel(value) {
  return PROPERTY_TYPES.find((type) => type.value === value)?.label ?? value;
}

export function formatRent(amount) {
  return `ETB ${Number(amount).toLocaleString("en-US", { maximumFractionDigits: 0 })} / month`;
}
