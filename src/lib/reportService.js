import { supabase } from "@/lib/supabaseClient";

export const REPORT_REASONS = [
  { value: "fake_listing", label: "Fake or non-existent property" },
  { value: "duplicate_listing", label: "Duplicate listing or reused photos" },
  { value: "ownership_concern", label: "Unclear ownership or authorization" },
  { value: "misleading_information", label: "Incorrect or misleading details" },
  { value: "suspicious_payment", label: "Suspicious deposit or payment request" },
  { value: "harassment_or_safety", label: "Harassment or safety concern" },
  { value: "other", label: "Other concern" },
];

export async function submitPropertyReport({ propertyId, category, description, files = [] }) {
  const { data: reportId, error } = await supabase.rpc("submit_property_report", {
    p_property_id: propertyId, p_category: category, p_description: description,
  });
  if (error) throw error;

  for (const file of files) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100);
    const path = `${(await supabase.auth.getUser()).data.user.id}/${reportId}/${crypto.randomUUID()}-${safeName}`;
    const upload = await supabase.storage.from("report-evidence").upload(path, file, { upsert: false, contentType: file.type });
    if (upload.error) throw upload.error;
    const record = await supabase.from("property_report_evidence").insert({ report_id: reportId, storage_path: path, file_name: file.name });
    if (record.error) throw record.error;
  }
  return reportId;
}

export async function fetchMyReports() {
  const { data, error } = await supabase.from("property_reports")
    .select("id, category, description, status, admin_notes, created_at, properties(title, city, neighborhood), property_report_evidence(id, storage_path, file_name)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function fetchAllReports() {
  const { data, error } = await supabase.from("property_reports")
    .select("id, property_id, reporter_id, category, description, status, admin_notes, created_at, reviewed_at, properties(title, city, neighborhood, monthly_rent_etb, advertiser_id), reporter:profiles!property_reports_reporter_id_fkey(full_name, phone), property_report_evidence(id, storage_path, file_name)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const reports = data || [];
  for (const report of reports) {
    const results = await Promise.all((report.property_report_evidence || []).map(async (item) => {
      const { data: signed, error: signedError } = await supabase.storage.from("report-evidence").createSignedUrl(item.storage_path, 300);
      return { ...item, url: signedError ? null : signed.signedUrl };
    }));
    report.evidence = results;
  }
  return reports;
}

export async function reviewReport(reportId, status, notes) {
  const { error } = await supabase.rpc("admin_review_property_report", {
    p_report_id: reportId, p_status: status, p_admin_notes: notes || null,
  });
  if (error) throw error;
}
