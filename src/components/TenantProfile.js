"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import useRequireLogin from "@/hooks/useRequireLogin";
import { fetchMyAccount } from "@/lib/accountService";
import { fetchMyReports } from "@/lib/reportService";
import { supabase } from "@/lib/supabaseClient";
import styles from "./TenantPages.module.css";

// Account management for tenants: edit profile name and see
// submitted reports and their statuses.
export default function TenantProfile() {
  const { user, isCheckingLogin } = useRequireLogin();
  const [profile, setProfile] = useState(null);
  const [fullName, setFullName] = useState("");
  const [reports, setReports] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchMyAccount(user.id)
      .then((account) => {
        if (!active) return;
        setProfile(account.profile);
        setFullName(account.profile?.full_name || "");
      })
      .catch((err) => active && setError(err.message || "Could not load your profile."));
    fetchMyReports().then((rows) => active && setReports(rows)).catch(() => {});
    return () => { active = false; };
  }, [user]);

  async function saveName(event) {
    event.preventDefault();
    setError(""); setSuccess(""); setBusy("name");
    try {
      const name = fullName.trim();
      if (name.length < 2) throw new Error("Enter your full name.");
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ full_name: name })
        .eq("id", user.id);
      if (updateError) throw updateError;
      setProfile((current) => ({ ...current, full_name: name }));
      setSuccess("Your profile has been updated.");
    } catch (err) {
      setError(err.message || "Could not update your profile.");
    } finally {
      setBusy("");
    }
  }

  if (isCheckingLogin || !profile) return <main className={styles.page}>Loading your profile...</main>;

  const openReports = reports.filter((report) => ["pending", "in_review"].includes(report.status)).length;

  return (
    <main className={styles.page}>
      <header>
        <p className={styles.eyebrow}>ACCOUNT</p>
        <h1 className={styles.title}>My profile</h1>
        <p className={styles.intro}>Edit your details and check your submitted reports.</p>
      </header>

      {error && <p className={styles.error} role="alert">{error}</p>}
      {success && <p className={styles.success} role="status">{success}</p>}

      <section className={styles.panel}>
        <h2>Profile details</h2>
        <p>Phone number: <strong>{profile.phone || "not available"}</strong></p>
        <form className={styles.form} onSubmit={saveName}>
          <label>
            Full name
            <input value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={100} required />
          </label>
          <button className={styles.button} disabled={busy === "name"}>
            {busy === "name" ? "Saving..." : "Save profile"}
          </button>
        </form>
      </section>

      <section className={styles.panel}>
        <h2>My reports</h2>
        <p>
          You have submitted {reports.length} report{reports.length === 1 ? "" : "s"}
          {openReports > 0 ? `, ${openReports} still being reviewed` : ""}.
        </p>
        <Link className={styles.detailsLink} href="/tenant/reports">View reports and statuses →</Link>
      </section>
    </main>
  );
}
