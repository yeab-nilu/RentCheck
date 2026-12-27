// Reasons a tenant can report a property. The database enforces the
// same list (database/013_...sql). Kept in its own module so tests can
// import it without the Supabase client.

export const REPORT_REASONS = [
  { value: "fake_photos", label: "Fake property photos" },
  { value: "nonexistent_property", label: "Property does not exist" },
  { value: "duplicate_listing", label: "Duplicate listing" },
  { value: "impersonation", label: "Advertiser impersonating the actual owner" },
  { value: "incorrect_price_or_details", label: "Incorrect price or property details" },
  { value: "suspicious_phone_or_scam", label: "Suspicious phone number or possible scam" },
  { value: "suspicious_payment", label: "Suspicious deposit or payment request" },
  { value: "harassment_or_safety", label: "Harassment or safety concern" },
  { value: "other", label: "Other concern" },
  // Older reasons, kept so reports submitted before migration 013 still
  // show a readable label.
  { value: "fake_listing", label: "Fake or non-existent property" },
  { value: "ownership_concern", label: "Unclear ownership or authorization" },
  { value: "misleading_information", label: "Incorrect or misleading details" },
];
