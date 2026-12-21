"use client";

import { useEffect, useState } from "react";
import useRequireLogin from "@/hooks/useRequireLogin";
import { fetchMyAccount } from "@/lib/accountService";
import DashboardShell from "./DashboardShell";
import styles from "./DashboardShell.module.css";

export default function TenantDashboard() {
  const { user, isCheckingLogin } = useRequireLogin();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchMyAccount(user.id).then((account) => {
      if (!active) return;
      if (!account.isOnboarded) window.location.assign("/onboarding");
      else if (!account.roles.includes("tenant")) window.location.assign("/dashboard");
      else setProfile(account.profile);
    }).catch((err) => active && setError(err.message || "Could not load your account.")).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [user]);

  if (isCheckingLogin || loading) return <main className={styles.loading}>Loading your tenant dashboard...</main>;
  if (error) return <main className={styles.loading}><p className={styles.error}>{error}</p></main>;
  if (!profile) return null;

  return <DashboardShell title="Tenant dashboard" eyebrow="YOUR RENTCHECK SPACE" profile={profile} roleLabel="Tenant" navItems={[{href:"/tenant/dashboard",label:"Overview",icon:"⌂"},{href:"/properties",label:"Browse properties",icon:"⌕"},{href:"/tenant/reports",label:"My reports",icon:"⚑"},{href:"/dashboard",label:"My account",icon:"◉"}]}>
    <div className={styles.sectionTitle}><div><p>YOUR RENTAL SEARCH</p><h2>Find a place with confidence</h2></div></div>
    <div className={styles.cards}>
      <article className={styles.card}><h3>Browse rental properties</h3><p>Explore available listings, compare rent and location, and review the information provided by advertisers.</p><a className={styles.action} href="/properties">Explore properties →</a></article>
      <article className={styles.card}><h3>Report a suspicious listing</h3><p>Submit a report with details and optional evidence, then track the review status from your account.</p><a className={styles.action} href="/tenant/reports">My reports →</a></article>
      <article className={styles.card}><h3>Check before you commit</h3><p>Look for verification details, review property photos carefully, and avoid sending money before confirming a listing.</p><a className={styles.secondary} href="/properties">View available listings →</a></article>
    </div>
    <div className={styles.sectionTitle}><div><p>ACCOUNT</p><h2>Your profile</h2></div></div>
    <article className={styles.card}><h3>{profile.full_name || "RentCheck tenant"}</h3><p>Your account is registered with phone number {profile.phone || "not available"}. Keep your contact details secure and never share your login verification code.</p></article>
  </DashboardShell>;
}
