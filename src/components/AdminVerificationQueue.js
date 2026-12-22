"use client";

import { useEffect, useState } from "react";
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
  const [documentErrors, setDocumentErrors] = useState({});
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
      setDocumentUrls({});
      setDocumentErrors({});
      const urlEntries = await Promise.all(rows.map(async (row) => {
        const [identityResult, authorizationResult] = await Promise.allSettled([
          createVerificationDocumentUrl(row.identity_document_path),
          createVerificationDocumentUrl(row.authorization_document_path),
        ]);
        const urls = {
          identity: identityResult.status === "fulfilled" ? identityResult.value : null,
          authorization: authorizationResult.status === "fulfilled" ? authorizationResult.value : null,
        };
        const error = identityResult.status === "rejected" || authorizationResult.status === "rejected";
        return [row.id, { urls, error }];
      }));
      setDocumentUrls(Object.fromEntries(urlEntries.map(([id, result]) => [id, result.urls])));
      const failedRequests = urlEntries.filter(([, result]) => result.error).map(([id]) => id);
      setDocumentErrors(Object.fromEntries(failedRequests.map((id) => [id, true])));
      if (failedRequests.length > 0) {
        setErrorMessage("Some evidence links could not be opened. Refresh the queue and try again.");
      }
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
      <div className={styles.queueHeader}>
        <div>
          <h1>Landlord verification review</h1>
          <p className={styles.intro}>Review identity and property authorization evidence before approving an advertiser.</p>
        </div>
        <button className={styles.refresh} type="button" onClick={loadRequests} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh requests"}
        </button>
      </div>

      {errorMessage && <p className={styles.error} role="alert">{errorMessage}</p>}
      {successMessage && <p className={styles.success} role="status">{successMessage}</p>}
      {!loading && requests.length > 0 && <p className={styles.count}>{requests.length} pending request{requests.length === 1 ? "" : "s"}</p>}

      {loading ? <p>Loading requests...</p> : requests.length === 0 ? (
        <div className={styles.empty}>There are no pending verification requests. Refresh to check for new submissions.</div>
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
                {documentUrls[request.id]?.identity
                  ? <a href={documentUrls[request.id].identity} target="_blank" rel="noreferrer">View identity document ↗</a>
                  : <span>Identity document unavailable</span>}
                {documentUrls[request.id]?.authorization
                  ? <a href={documentUrls[request.id].authorization} target="_blank" rel="noreferrer">View ownership / authorization evidence ↗</a>
                  : <span>Authorization document unavailable</span>}
              </div>
              {documentErrors[request.id] && (
                <p className={styles.documentError} role="alert">One or more evidence links failed to load; the request is still in the queue.</p>
              )}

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
                  disabled={busyId === request.id || !documentUrls[request.id]?.identity || !documentUrls[request.id]?.authorization}
                  onClick={() => handleReview(request.id, "approved")}
                >
                  {busyId === request.id ? "Saving..." : "Approve"}
                </button>
                <button
                  className={styles.reject}
                  disabled={busyId === request.id || !documentUrls[request.id]?.identity || !documentUrls[request.id]?.authorization}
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
