import { supabase } from "@/lib/supabaseClient";

// Reads everything we know about the logged-in person.
// The database rules (RLS) make sure each person only ever gets their own rows.
export async function fetchMyAccount(userId) {
  const [profileResult, rolesResult, advertiserResult] = await Promise.all([
    supabase.from("profiles").select("id, phone, full_name").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
    supabase.from("advertiser_profiles").select("advertiser_type, business_name, verification_status").eq("user_id", userId).maybeSingle(),
  ]);

  const firstError = profileResult.error || rolesResult.error || advertiserResult.error;
  if (firstError) throw firstError;

  const roles = (rolesResult.data || []).map((row) => row.role);
  return {
    profile: profileResult.data,
    roles,
    advertiserProfile: advertiserResult.data,
    // A person has finished onboarding once they have at least one role.
    isOnboarded: roles.length > 0,
  };
}

// Saves name + chosen roles in one go, using the database function complete_onboarding().
export async function submitOnboarding({ fullName, wantsTenant, wantsAdvertiser, advertiserType, businessName }) {
  const { error } = await supabase.rpc("complete_onboarding", {
    p_full_name: fullName.trim(),
    p_wants_tenant: wantsTenant,
    p_wants_advertiser: wantsAdvertiser,
    p_advertiser_type: wantsAdvertiser ? advertiserType : null,
    p_business_name: wantsAdvertiser ? businessName.trim() : null,
  });
  if (error) throw error;
}
