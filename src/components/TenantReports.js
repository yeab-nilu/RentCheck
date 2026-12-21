"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import useRequireLogin from "@/hooks/useRequireLogin";
import { fetchMyAccount } from "@/lib/accountService";
import { fetchMyReports, REPORT_REASONS, submitPropertyReport } from "@/lib/reportService";
import styles from "./Reports.module.css";

const statusLabel = { pending: "Submitted", in_review: "Under review", resolved: "Resolved", rejected: "Closed" };
export default function TenantReports() {
  const { user, isCheckingLogin } = useRequireLogin();
  const [accountReady, setAccountReady] = useState(false);
  const [propertyId, setPropertyId] = useState("");
  const [category, setCategory] = useState("fake_listing");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try { setReports(await fetchMyReports()); }
    catch (err) { setError(err.message || "Could not load your reports."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchMyAccount(user.id).then((account) => {
      if (!account.isOnboarded) window.location.assign("/onboarding");
      else if (!account.roles.includes("tenant")) window.location.assign("/dashboard");
      else if (active) setAccountReady(true);
    }).catch((err) => active && setError(err.message || "Could not verify your account."));
    const params = new URLSearchParams(window.location.search);
    if (params.get("propertyId")) setPropertyId(params.get("propertyId"));
    return () => { active = false; };
  }, [user]);
  useEffect(() => { if (accountReady) load(); }, [accountReady, load]);

  async function handleSubmit(event) {
    event.preventDefault(); setError(""); setSuccess("");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(propertyId.trim())) {
      setError("Enter the valid property ID shown on the property details page."); return;
    }
    if (files.length > 3 || files.some((file) => file.size > 5 * 1024 * 1024)) {
      setError("You can attach up to 3 files, each no larger than 5 MB."); return;
    }
    setBusy(true);
    try {
      await submitPropertyReport({ propertyId: propertyId.trim(), category, description, files });
      setSuccess("Your report has been submitted. You can track its status below.");
      setDescription(""); setFiles([]); await load();
    } catch (err) { setError(err.message || "Could not submit your report."); }
    finally { setBusy(false); }
  }

  if (isCheckingLogin || !accountReady) return <main className={styles.page}>Checking your tenant account...</main>;
  return <main className={styles.page}>
    <header className={styles.top}><div><p className={styles.eyebrow}>TENANT SAFETY CENTER</p><h1>Report a property</h1><p className={styles.intro}>Tell RentCheck about a suspicious listing or safety concern. Reports are reviewed by an administrator; submitting a report does not automatically prove wrongdoing.</p></div><Link href="/tenant/dashboard">← Tenant dashboard</Link></header>
    <div className={styles.notice}><strong>Before you submit:</strong> Include facts you personally observed. Do not upload passwords, OTP codes, bank details, or unrelated personal information. If you are in immediate danger, contact local emergency services.</div>
    <section className={styles.panel}><h2>Submit a report</h2>
      <form className={styles.form} onSubmit={handleSubmit}>
        <label>Property ID <span className={styles.hint}>Open the listing details and copy its ID.</span><input value={propertyId} onChange={(e)=>setPropertyId(e.target.value)} placeholder="Paste property UUID" required /></label>
        <label>Reason for reporting<select value={category} onChange={(e)=>setCategory(e.target.value)}>{REPORT_REASONS.map((reason)=><option key={reason.value} value={reason.value}>{reason.label}</option>)}</select></label>
        <label>What happened?<span className={styles.hint}>At least 20 characters. Explain what you saw, when it happened, and why it concerns you.</span><textarea value={description} onChange={(e)=>setDescription(e.target.value)} minLength={20} maxLength={2000} required placeholder="Describe the concern clearly..." /></label>
        <label>Supporting evidence (optional)<span className={styles.hint}>Up to 3 images or PDF files, 5 MB each.</span><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onChange={(e)=>setFiles(Array.from(e.target.files || []))} /></label>
        {files.length > 0 && <p className={styles.muted}>{files.length} file(s) selected: {files.map(f=>f.name).join(", ")}</p>}
        {error && <p className={styles.error}>{error}</p>}{success && <p className={styles.success}>{success}</p>}
        <button className={styles.button} disabled={busy}>{busy ? "Submitting report..." : "Submit report"}</button>
      </form>
    </section>
    <section><h2>Your submitted reports</h2>{loading ? <p className={styles.muted}>Loading reports...</p> : reports.length === 0 ? <div className={styles.empty}>You have not submitted any reports yet.</div> : reports.map((report)=><article className={styles.report} key={report.id}>
      <div className={styles.reportHead}><div><h2>{report.properties?.title || "Property listing"}</h2><p>{report.properties?.neighborhood}, {report.properties?.city} · {new Date(report.created_at).toLocaleString()}</p></div><span className={`${styles.status} ${styles[report.status]}`}>{statusLabel[report.status]}</span></div>
      <p className={styles.muted}>Reason: {REPORT_REASONS.find(r=>r.value===report.category)?.label || report.category}</p><p className={styles.description}>{report.description}</p>
      {report.property_report_evidence?.length > 0 && <p className={styles.muted}>Evidence attached: {report.property_report_evidence.map(f=>f.file_name).join(", ")}</p>}
      {report.admin_notes && <div className={styles.notice}><strong>Administrator update:</strong> {report.admin_notes}</div>}
    </article>)}</section>
  </main>;
}
