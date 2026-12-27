import { supabase } from "./supabaseClient";
import { prepareImageForUpload } from "./prepareImageForUpload";
import { calculateDifferenceHash } from "./imageHash";
import { propertySortOrder } from "./propertyOptions";

const PHOTO_BUCKET = "property-photos";

// Creates a property listing in 4 steps:
//   1. save the details (as a draft, invisible to others)
//   2. upload each photo to storage
//   3. save the photo list
//   4. publish (the database refuses unless there are 3 to 10 photos)
// If anything fails midway the property simply stays a draft.
export async function createPropertyListing({ userId, form, photos, onProgress = () => {} }) {
  const { data: advertiserProfile, error: advertiserProfileError } = await supabase
    .from("advertiser_profiles")
    .select("verification_status")
    .eq("user_id", userId)
    .single();
  if (advertiserProfileError) throw advertiserProfileError;

  const canPublish = advertiserProfile.verification_status === "verified";
  onProgress("Saving details...");
  const { data: property, error: propertyError } = await supabase
    .from("properties")
    .insert({
      advertiser_id: userId,
      title: form.title.trim(),
      description: form.description.trim(),
      property_type: form.propertyType,
      city: form.city.trim(),
      neighborhood: form.neighborhood.trim(),
      monthly_rent_etb: Number(form.monthlyRent),
      bedrooms: Number(form.bedrooms),
      bathrooms: Number(form.bathrooms),
      size_sqm: form.sizeSqm === "" ? null : Number(form.sizeSqm),
      furnished: form.furnished,
      amenities: form.amenities || [],
    })
    .select("id")
    .single();
  if (propertyError) throw propertyError;

  const uploadedPaths = [];
  let photoRowsSaved = false;
  try {
    for (let index = 0; index < photos.length; index++) {
      onProgress(`Uploading photo ${index + 1} of ${photos.length}...`);
      const image = await prepareImageForUpload(photos[index].file);
      const path = `${userId}/${property.id}/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(path, image, { contentType: image.type || "image/jpeg" });
      if (uploadError) throw uploadError;
      uploadedPaths.push({ storage_path: path, image_hash: await calculateDifferenceHash(image) });
    }

    const { error: photoRowsError } = await supabase.from("property_photos").insert(
      uploadedPaths.map(({ storage_path, image_hash }, sort_order) => ({ property_id: property.id, storage_path, sort_order, image_hash }))
    );
    if (photoRowsError) throw photoRowsError;
    photoRowsSaved = true;

    if (canPublish) {
      onProgress("Publishing...");
      const { error: publishError } = await supabase.rpc("publish_property", { p_property_id: property.id });
      if (publishError && !publishError.message?.includes("identity must be verified")) throw publishError;
    } else {
      onProgress("Saving a private draft...");
    }
  } catch (error) {
    if (!photoRowsSaved && uploadedPaths.length > 0) {
      await supabase.storage.from(PHOTO_BUCKET).remove(uploadedPaths.map((item) => item.storage_path));
    }
    throw error;
  }
  return property.id;
}

// The advertiser's own properties, newest first, each with a cover photo address.
export async function fetchMyProperties(userId) {
  const { data, error } = await supabase
    .from("properties")
    .select(`id, title, property_type, city, neighborhood, monthly_rent_etb, bedrooms, bathrooms,
             listing_status, availability_status, verification_status, created_at,
             property_photos (storage_path, sort_order)`)
    .eq("advertiser_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;

  return data.map((property) => {
    const photos = [...property.property_photos].sort((a, b) => a.sort_order - b.sort_order);
    return { ...property, coverPhotoUrl: photos.length ? photoPublicUrl(photos[0].storage_path) : null };
  });
}

export function photoPublicUrl(storagePath) {
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(storagePath).data.publicUrl;
}


// Migration 013 adds the amenities column. Until it has been applied to
// a database, asking for that column fails the whole query and the
// properties page cannot open, so fall back to the older column list.
function isMissingAmenitiesError(error) {
  return Boolean(error?.message?.includes("amenities"));
}

const BROWSE_COLUMNS = `id, title, description, property_type, city, neighborhood,
             monthly_rent_etb, bedrooms, bathrooms, size_sqm, furnished, amenities,
             listing_status, availability_status, verification_status, created_at,
             property_photos (storage_path, sort_order)`;
const BROWSE_COLUMNS_WITHOUT_AMENITIES = BROWSE_COLUMNS.replace(" furnished, amenities,", " furnished,");

const DETAIL_COLUMNS = `id, title, description, property_type, city, neighborhood,
             monthly_rent_etb, bedrooms, bathrooms, size_sqm, furnished, amenities,
             availability_status, verification_status, created_at,
             property_photos (id, storage_path, sort_order)`;
const DETAIL_COLUMNS_WITHOUT_AMENITIES = DETAIL_COLUMNS.replace(" furnished, amenities,", " furnished,");

// Publicly browse published listings. The database RLS policy in migration 004
// ensures this query cannot expose drafts, hidden, suspended, or removed listings.
export async function fetchPublishedProperties(filters = {}) {
  async function runQuery(columns) {
    let query = supabase
      .from("properties")
      .select(columns)
      .eq("listing_status", "active")
      .eq("availability_status", "available");

    if (filters.city?.trim()) query = query.ilike("city", `%${filters.city.trim()}%`);
    if (filters.neighborhood?.trim()) query = query.ilike("neighborhood", `%${filters.neighborhood.trim()}%`);
    if (filters.propertyType) query = query.eq("property_type", filters.propertyType);
    if (filters.minRent !== "" && filters.minRent != null) query = query.gte("monthly_rent_etb", Number(filters.minRent));
    if (filters.maxRent !== "" && filters.maxRent != null) query = query.lte("monthly_rent_etb", Number(filters.maxRent));
    if (filters.bedrooms !== "" && filters.bedrooms != null) query = query.eq("bedrooms", Number(filters.bedrooms));

    const sort = propertySortOrder(filters.sort);
    return query.order(sort.column, { ascending: sort.ascending });
  }

  let { data, error } = await runQuery(BROWSE_COLUMNS);
  if (error && isMissingAmenitiesError(error)) {
    ({ data, error } = await runQuery(BROWSE_COLUMNS_WITHOUT_AMENITIES));
  }
  if (error) throw error;

  return (data || []).map((property) => {
    const photos = [...(property.property_photos || [])].sort((a, b) => a.sort_order - b.sort_order);
    return {
      ...property,
      amenities: property.amenities || [],
      coverPhotoUrl: photos.length ? photoPublicUrl(photos[0].storage_path) : null,
    };
  });
}

// Read one active listing and its photos for the public detail page.
export async function fetchPublishedProperty(propertyId) {
  async function runQuery(columns) {
    return supabase
      .from("properties")
      .select(columns)
      .eq("id", propertyId)
      .eq("listing_status", "active")
      .eq("availability_status", "available")
      .maybeSingle();
  }

  let { data, error } = await runQuery(DETAIL_COLUMNS);
  if (error && isMissingAmenitiesError(error)) {
    ({ data, error } = await runQuery(DETAIL_COLUMNS_WITHOUT_AMENITIES));
  }
  if (error) throw error;
  if (!data) return null;

  const photos = [...(data.property_photos || [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((photo) => ({ ...photo, url: photoPublicUrl(photo.storage_path) }));

  return { ...data, amenities: data.amenities || [], photos };
}

// The SQL function returns aggregate market information only when enough
// similar published listings exist. It never returns another advertiser's details.
export async function fetchPriceInsight(propertyId) {
  const { data, error } = await supabase.rpc("price_insight", {
    p_property_id: propertyId,
  });
  if (error) throw error;
  return data?.[0] || null;
}


// Update editable details and availability for an advertiser's own listing.
export async function updateMyProperty(propertyId, form) {
  const { data, error } = await supabase
    .from("properties")
    .update({
      title: form.title.trim(),
      description: form.description.trim(),
      property_type: form.propertyType,
      city: form.city.trim(),
      neighborhood: form.neighborhood.trim(),
      monthly_rent_etb: Number(form.monthlyRent),
      bedrooms: Number(form.bedrooms),
      bathrooms: Number(form.bathrooms),
      size_sqm: form.sizeSqm === "" ? null : Number(form.sizeSqm),
      furnished: form.furnished,
      amenities: form.amenities || [],
      availability_status: form.availabilityStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", propertyId)
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export async function setPropertyAvailability(propertyId, availabilityStatus) {
  const { error } = await supabase
    .from("properties")
    .update({ availability_status: availabilityStatus, updated_at: new Date().toISOString() })
    .eq("id", propertyId);
  if (error) throw error;
}

export async function publishMyProperty(propertyId) {
  const { error } = await supabase.rpc("publish_property", { p_property_id: propertyId });
  if (error) throw error;
}

// Who advertises a published property, and whether their identity is
// verified. The database function never exposes phone numbers.
export async function fetchAdvertiserInfo(propertyId) {
  const { data, error } = await supabase.rpc("public_advertiser_info", {
    p_property_id: propertyId,
  });
  if (error) throw error;
  return data?.[0] || null;
}
