"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import useRequireAdmin from "@/hooks/useRequireAdmin";
import {
  createVerificationDocumentUrl,
  fetchPendingVerifications,
  reviewVerification,
} from "@/lib/verificationService";
import styles from "./AdminVerificationQueue.module.css";

export default function AdminVerificationQueue() {
  const { isChecking, isAdmin, loadError } = useRequireAdmin();
  const [requests, setRequests] = useState([]);
  const [documentUrls, setDocumentUrls] = useState({});
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function loadRequests() {
    setLoading(true);
    setErrorMessage("");
    try {
      const rows = await fetchPendingVerifications();
      setRequests(rows);
      const urlEntries = await Promise.all(rows.map(async (row) => {
        const [identity, authorization] = await Promise.all([
          createVerificationDocumentUrl(row.identity_document_path),
          createVerificationDocumentUrl(row.authorization_document_path),
        ]);
        return [row.id, { identity, authorization }];
      }));
      setDocumentUrls(Object.fromEntries(urlEntries));
    } catch (error) {
      setErrorMessage(error.message || "Could not load verification requests.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isAdmin) loadRequests();
  }, [isAdmin]);

  async function handleReview(requestId, decision) {
    setBusyId(requestId);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      await reviewVerification(requestId, decision, notes[requestId] || "");
      setSuccessMessage(`Request ${decision}.`);
      await loadRequests();
    } catch (error) {
      setErrorMessage(error.message || "Review could not be saved.");
    } finally {
      setBusyId("");
    }
  }

  if (isChecking) return <main className={styles.page}>Checking administrator access...</main>;
  if (loadError) return <main className={styles.page}>Could not verify administrator permissions.</main>;
  if (!isAdmin) return null;

  return (
    <main className={styles.page}>
      <Link href="/dashboard" className={styles.back}>← Back to dashboard</Link>
      <h1>Landlord verification review</h1>
      <p className={styles.intro}>Review identity and property authorization evidence before approving an advertiser.</p>

      {errorMessage && <p className={styles.error} role="alert">{errorMessage}</p>}
      {successMessage && <p className={styles.success} role="status">{successMessage}</p>}

      {loading ? <p>Loading requests...</p> : requests.length === 0 ? (
        <div className={styles.empty}>There are no pending verification requests.</div>
      ) : (
        <div className={styles.list}>
          {requests.map((request) => (
            <article className={styles.card} key={request.id}>
              <div className={styles.cardTop}>
                <div>
                  <p className={styles.label}>Applicant</p>
                  <h2>{request.legal_name}</h2>
                  <p className={styles.meta}>Document: {request.document_type.replaceAll("_", " ")}</p>
                  <p className={styles.meta}>Submitted: {new Date(request.created_at).toLocaleString()}</p>
                </div>
                <span className={styles.pending}>Pending</span>
              </div>

              <div className={styles.documents}>
                <a href={documentUrls[request.id]?.identity} target="_blank" rel="noreferrer">
                  View identity document ↗
                </a>
                <a href={documentUrls[request.id]?.authorization} target="_blank" rel="noreferrer">
                  View ownership / authorization evidence ↗
                </a>
              </div>

              <label className={styles.label} htmlFor={`notes-${request.id}`}>Review note (optional)</label>
              <textarea
                id={`notes-${request.id}`}
                value={notes[request.id] || ""}
                onChange={(event) => setNotes((current) => ({ ...current, [request.id]: event.target.value }))}
                placeholder="Explain the decision or what needs to be corrected..."
                rows={3}
                maxLength={1000}
              />

              <div className={styles.actions}>
                <button
                  className={styles.approve}
                  disabled={busyId === request.id || !documentUrls[request.id]}
                  onClick={() => handleReview(request.id, "approved")}
                >
                  {busyId === request.id ? "Saving..." : "Approve"}
                </button>
                <button
                  className={styles.reject}
                  disabled={busyId === request.id || !documentUrls[request.id]}
                  onClick={() => handleReview(request.id, "rejected")}
                >
                  Reject
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
