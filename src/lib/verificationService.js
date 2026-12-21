import { supabase } from "@/lib/supabaseClient";

const BUCKET = "verification-documents";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

function validateDocument(file, label) {
  if (!file) throw new Error(`${label} is required.`);
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error(`${label}: upload a JPG, PNG, WEBP, or PDF file.`);
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`${label}: file size must be 10 MB or less.`);
  }
}

function extensionFor(file) {
  if (file.type === "application/pdf") return "pdf";
  if (file.type === "image/png") return "png";
  if (file.type === "image/webp") return "webp";
  return "jpg";
}

export async function fetchMyVerificationRequest(userId) {
  const { data, error } = await supabase
    .from("advertiser_verification_requests")
    .select("id, legal_name, document_type, status, review_notes, created_at, reviewed_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function submitVerification({
  userId,
  legalName,
  documentType,
  identityFile,
  authorizationFile,
}) {
  validateDocument(identityFile, "Identity document");
  validateDocument(authorizationFile, "Ownership/authorization document");

  const requestId = crypto.randomUUID();
  const identityPath = `${userId}/${requestId}/identity-${crypto.randomUUID()}.${extensionFor(identityFile)}`;
  const authorizationPath = `${userId}/${requestId}/authorization-${crypto.randomUUID()}.${extensionFor(authorizationFile)}`;
  const uploaded = [];

  try {
    const identityUpload = await supabase.storage
      .from(BUCKET)
      .upload(identityPath, identityFile, { contentType: identityFile.type, upsert: false });
    if (identityUpload.error) throw identityUpload.error;
    uploaded.push(identityPath);

    const authorizationUpload = await supabase.storage
      .from(BUCKET)
      .upload(authorizationPath, authorizationFile, { contentType: authorizationFile.type, upsert: false });
    if (authorizationUpload.error) throw authorizationUpload.error;
    uploaded.push(authorizationPath);

    const { error } = await supabase.rpc("submit_advertiser_verification", {
      p_request_id: requestId,
      p_legal_name: legalName.trim(),
      p_document_type: documentType,
      p_identity_document_path: identityPath,
      p_authorization_document_path: authorizationPath,
    });
    if (error) throw error;

    return requestId;
  } catch (error) {
    if (uploaded.length) {
      await supabase.storage.from(BUCKET).remove(uploaded);
    }
    throw error;
  }
}

export async function fetchPendingVerifications() {
  const { data, error } = await supabase
    .from("advertiser_verification_requests")
    .select("id, user_id, legal_name, document_type, identity_document_path, authorization_document_path, created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function createVerificationDocumentUrl(path) {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 60 * 5);
  if (error) throw error;
  return data.signedUrl;
}

export async function reviewVerification(requestId, decision, notes) {
  const { error } = await supabase.rpc("review_advertiser_verification", {
    p_request_id: requestId,
    p_decision: decision,
    p_review_notes: notes || null,
  });
  if (error) throw error;
}
