import { supabase } from "./supabaseClient";
import { photoPublicUrl } from "./propertyService";

// Saved (favorite) properties. Row Level Security guarantees a tenant
// only ever sees and changes their own saved list.

export async function fetchSavedPropertyIds() {
  const { data, error } = await supabase.from("saved_properties").select("property_id");
  if (error) throw error;
  return new Set((data || []).map((row) => row.property_id));
}

export async function saveProperty(tenantId, propertyId) {
  const { error } = await supabase
    .from("saved_properties")
    // ignoreDuplicates = INSERT ... ON CONFLICT DO NOTHING, which only
    // needs INSERT permission (a plain upsert also needs UPDATE and
    // fails with "permission denied for table saved_properties").
    .upsert(
      { tenant_id: tenantId, property_id: propertyId },
      { onConflict: "tenant_id,property_id", ignoreDuplicates: true },
    );
  if (error) throw error;
}

export async function removeSavedProperty(tenantId, propertyId) {
  const { error } = await supabase
    .from("saved_properties")
    .delete()
    .eq("tenant_id", tenantId)
    .eq("property_id", propertyId);
  if (error) throw error;
}

// The tenant's saved properties, most recently saved first. Properties
// that were rented or unpublished after saving still appear, marked
// with their current status.
export async function fetchSavedProperties() {
  const { data, error } = await supabase
    .from("saved_properties")
    .select(`created_at,
             properties (id, title, property_type, city, neighborhood,
                         monthly_rent_etb, bedrooms, bathrooms, size_sqm,
                         furnished, listing_status,
                         availability_status, verification_status,
                         property_photos (storage_path, sort_order))`)
    .order("created_at", { ascending: false });
  if (error) throw error;

  return (data || [])
    .filter((row) => row.properties)
    .map((row) => {
      const property = row.properties;
      const photos = [...(property.property_photos || [])].sort((a, b) => a.sort_order - b.sort_order);
      return {
        ...property,
        savedAt: row.created_at,
        coverPhotoUrl: photos.length ? photoPublicUrl(photos[0].storage_path) : null,
      };
    });
}
