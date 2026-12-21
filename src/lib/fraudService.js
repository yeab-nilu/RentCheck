import { supabase } from "@/lib/supabaseClient";
import { photoPublicUrl } from "@/lib/propertyService";

export async function fetchFlaggedProperties() {
  const { data, error } = await supabase
    .from("properties")
    .select(`id, title, city, neighborhood, monthly_rent_etb, created_at,
             advertiser_id, property_photos (id, storage_path, sort_order, image_hash)`)
    .eq("verification_status", "flagged")
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data || []).map((property) => ({
    ...property,
    photos: [...(property.property_photos || [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((photo) => ({ ...photo, url: photoPublicUrl(photo.storage_path) })),
  }));
}

export async function reviewPropertyImageFlag(propertyId, decision) {
  const { error } = await supabase.rpc("review_property_image_flag", {
    p_property_id: propertyId,
    p_decision: decision,
  });
  if (error) throw error;
}
