import { createClient } from "@supabase/supabase-js";

// These two values come from your Supabase project (Settings -> API).
// They are saved in .env.local, never written directly in the code.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabase = createClient(url || "http://localhost", key || "missing");
export const supabaseIsConfigured = Boolean(url && key);
