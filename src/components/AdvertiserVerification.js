"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import useRequireAdvertiser from "@/hooks/useRequireAdvertiser";
import { fetchMyAccount } from "@/lib/accountService";
import {
  fetchMyVerificationRequest,
  submitVerification,
} from "@/lib/verificationService";
import styles from "./AdvertiserVerification.module.css";

const DOCUMENT_TYPES = [
  { value: "national_id", label: "National ID" },
  { value: "passport", label: "Passport" },
  { value: "driving_license", label: "Driving licence" },
];

export default function AdvertiserVerification() {
  const { user, isChecking, loadError } = useRequireAdvertiser();
  const [account, setAccount] = useState(null);
  const [latestRequest, setLatestRequest] = useState(null);
  const [legalName, setLegalName] = useState("");
  const [documentType, setDocumentType] = useState("national_id");
  const [identityFile, setIdentityFile] = useState(null);
  const [authorizationFile, setAuthorizationFile] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingData, setLoadingData] = useState(true);

  useEffect(() => {
    if (!user) return;
    Promise.all([fetchMyAccount(user.id), fetchMyVerificationRequest(user.id)])
      .then(([accountData, request]) => {
        setAccount(accountData);
        setLatestRequest(request);
        setLegalName(accountData.profile?.full_name || "");
      })
      .catch((error) => setErrorMessage(error.message || "Could not load verification details."))
      .finally(() => setLoadingData(false));
  }, [user]);

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (legalName.trim().length < 3) {
      setErrorMessage("Enter your full legal name.");
      return;
    }
    if (!identityFile || !authorizationFile) {
      setErrorMessage("Upload both your identity document and ownership/authorization evidence.");
      return;
    }

    setSaving(true);
    try {
      await submitVerification({
        userId: user.id,
        legalName,
        documentType,
        identityFile,
        authorizationFile,
      });
      const request = await fetchMyVerificationRequest(user.id);
      setLatestRequest(request);
      setIdentityFile(null);
      setAuthorizationFile(null);
      setSuccessMessage("Your verification request has been submitted for review.");
    } catch (error) {
      setErrorMessage(error.message || "We could not submit your request.");
    } finally {
      setSaving(false);
    }
  }

  if (isChecking || loadingData) return <main className={styles.page}>Loading verification details...</main>;
  if (loadError) return <main className={styles.page}>We could not check your account permissions.</main>;
  if (!account) return <main className={styles.page}>Unable to load your account.</main>;

  const status = account.advertiserProfile?.verification_status || "not_submitted";
  const hasPending = latestRequest?.status === "pending";
  const canSubmit = !hasPending && status !== "verified";

  return (
    <main className={styles.page}>
      <Link href="/dashboard" className={styles.back}>← Back to dashboard</Link>
      <section className={styles.card}>
        <p className={styles.eyebrow}>RENTCHECK TRUST & SAFETY</p>
        <h1>Advertiser verification</h1>
        <p className={styles.intro}>
          Submit documents so RentCheck can review your identity and your authority to advertise rental properties.
        </p>

        <div className={`${styles.status} ${styles[status] || ""}`}>
          <strong>Current status:</strong> {status.replaceAll("_", " ")}
        </div>

        {latestRequest?.review_notes && (
          <div className={styles.note}>
            <strong>Latest review note</strong>
            <p>{latestRequest.review_notes}</p>
          </div>
        )}

        {status === "verified" && (
          <p className={styles.success}>Your advertiser account has been verified.</p>
        )}

        {hasPending && (
          <p className={styles.info}>Your documents have been submitted. An administrator will review them.</p>
        )}

        {canSubmit && (
          <form onSubmit={handleSubmit}>
            <label className={styles.label} htmlFor="legalName">Full legal name</label>
            <input
              id="legalName"
              className={styles.input}
              value={legalName}
              onChange={(event) => setLegalName(event.target.value)}
              maxLength={120}
              required
            />

            <label className={styles.label} htmlFor="documentType">Identity document type</label>
            <select
              id="documentType"
              className={styles.input}
              value={documentType}
              onChange={(event) => setDocumentType(event.target.value)}
            >
              {DOCUMENT_TYPES.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>

            <label className={styles.label} htmlFor="identityFile">Identity document</label>
            <p className={styles.hint}>Upload a clear image or PDF of your ID, passport, or driving licence.</p>
            <input
              id="identityFile"
              className={styles.file}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              onChange={(event) => setIdentityFile(event.target.files?.[0] || null)}
              required
            />

            <label className={styles.label} htmlFor="authorizationFile">Property ownership / authorization evidence</label>
            <p className={styles.hint}>For example, ownership evidence or a written authorization from the owner.</p>
            <input
              id="authorizationFile"
              className={styles.file}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              onChange={(event) => setAuthorizationFile(event.target.files?.[0] || null)}
              required
            />

            <p className={styles.privacy}>
              Documents are stored in a private bucket and are only accessible to you and authorized administrators.
              Upload only documents you are entitled to share.
            </p>

            <button className={styles.button} disabled={saving}>
              {saving ? "Submitting..." : "Submit for verification"}
            </button>
          </form>
        )}

        {errorMessage && <p className={styles.error} role="alert">{errorMessage}</p>}
        {successMessage && <p className={styles.success} role="status">{successMessage}</p>}
      </section>
    </main>
  );
}
