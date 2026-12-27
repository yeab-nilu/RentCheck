"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import useRequireLogin from "@/hooks/useRequireLogin";
import { fetchMyAccount } from "@/lib/accountService";
import { fetchMyReports } from "@/lib/reportService";
import { normalizeEthiopianPhone } from "@/lib/ethiopianPhone";
import { supabase } from "@/lib/supabaseClient";
import styles from "./TenantPages.module.css";

// Account management for tenants: edit profile name, change the phone
// number used to log in (verified by SMS code), and see report status.
export default function TenantProfile() {
  const { user, isCheckingLogin } = useRequireLogin();
  const [profile, setProfile] = useState(null);
  const [fullName, setFullName] = useState("");
  const [reports, setReports] = useState([]);
  const [newPhone, setNewPhone] = useState("");
  const [code, setCode] = useState("");
  const [codeSentTo, setCodeSentTo] = useState("");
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

  async function sendPhoneCode(event) {
    event.preventDefault();
    setError(""); setSuccess("");
    const normalized = normalizeEthiopianPhone(newPhone);
    if (!normalized) {
      setError("Enter a valid Ethiopian mobile number, for example 0911 234 567.");
      return;
    }
    if (normalized === profile?.phone) {
      setError("That is already your current phone number.");
      return;
    }
    setBusy("phone");
    try {
      const { error: updateError } = await supabase.auth.updateUser({ phone: normalized });
      if (updateError) throw updateError;
      setCodeSentTo(normalized);
      setSuccess(`We sent a 6-digit code to ${normalized}. Enter it below to confirm the change.`);
    } catch (err) {
      setError(err.message || "Could not send a code to that number.");
    } finally {
      setBusy("");
    }
  }

  async function confirmPhoneCode(event) {
    event.preventDefault();
    setError(""); setSuccess("");
    if (!/^\d{6}$/.test(code)) {
      setError("The code has 6 digits.");
      return;
    }
    setBusy("code");
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        phone: codeSentTo,
        token: code,
        type: "phone_change",
      });
      if (verifyError) throw new Error("That code is wrong or has expired. Please try again.");
      const { data: syncedPhone, error: syncError } = await supabase.rpc("sync_my_phone");
      if (syncError) throw syncError;
      setProfile((current) => ({ ...current, phone: syncedPhone }));
      setCodeSentTo("");
      setCode("");
      setNewPhone("");
      setSuccess("Your phone number has been changed. Use the new number next time you log in.");
    } catch (err) {
      setError(err.message || "Could not change your phone number.");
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
        <p className={styles.intro}>Edit your details and manage the phone number you use to log in.</p>
      </header>

      {error && <p className={styles.error} role="alert">{error}</p>}
      {success && <p className={styles.success} role="status">{success}</p>}

      <section className={styles.panel}>
        <h2>Profile details</h2>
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
        <h2>Phone number</h2>
        <p>Current number: <strong>{profile.phone || "not available"}</strong></p>
        <p className={styles.hint}>
          Changing your number needs a code sent by SMS to the new number. Never share login codes with anyone,
          including people claiming to be RentCheck staff.
        </p>
        {!codeSentTo ? (
          <form className={styles.form} onSubmit={sendPhoneCode}>
            <label>
              New phone number
              <input
                value={newPhone}
                onChange={(event) => setNewPhone(event.target.value)}
                placeholder="e.g. 0911 234 567"
                inputMode="tel"
                required
              />
            </label>
            <button className={styles.secondaryButton} disabled={busy === "phone"}>
              {busy === "phone" ? "Sending code..." : "Send verification code"}
            </button>
          </form>
        ) : (
          <form className={styles.form} onSubmit={confirmPhoneCode}>
            <label>
              Code sent to {codeSentTo}
              <input
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                placeholder="6-digit code"
                required
              />
            </label>
            <button className={styles.button} disabled={busy === "code"}>
              {busy === "code" ? "Confirming..." : "Confirm new phone number"}
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => { setCodeSentTo(""); setCode(""); }}
            >
              Use a different number
            </button>
          </form>
        )}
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
