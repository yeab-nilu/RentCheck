"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import useRequireAdmin from "@/hooks/useRequireAdmin";
import { supabase } from "@/lib/supabaseClient";
import DashboardShell from "./DashboardShell";
import styles from "./DashboardShell.module.css";

const emptyStats = { users: 0, tenants: 0, advertisers: 0, listings: 0, flagged: 0, verifications: 0 };

export default function AdminDashboard() {
  const { user, isChecking, isAdmin, loadError } = useRequireAdmin();
  const [profile, setProfile] = useState(null);
  const [stats, setStats] = useState(emptyStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user || !isAdmin) return;
    let active = true;
    async function load() {
      const [profileResult, usersResult, rolesResult, propertiesResult, flaggedResult, verificationResult] = await Promise.all([
        supabase.from("profiles").select("full_name, phone").eq("id", user.id).maybeSingle(),
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase.from("user_roles").select("role"),
        supabase.from("properties").select("id", { count: "exact", head: true }),
        supabase.from("properties").select("id", { count: "exact", head: true }).eq("verification_status", "flagged"),
        supabase.from("advertiser_verification_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
      ]);
      const failure = [profileResult, usersResult, rolesResult, propertiesResult, flaggedResult, verificationResult].find((result) => result.error);
      if (failure) throw failure.error;
      const roleRows = rolesResult.data || [];
      if (active) {
        setProfile(profileResult.data);
        setStats({
          users: usersResult.count || 0,
          tenants: roleRows.filter((row) => row.role === "tenant").length,
          advertisers: roleRows.filter((row) => row.role === "advertiser").length,
          listings: propertiesResult.count || 0,
          flagged: flaggedResult.count || 0,
          verifications: verificationResult.count || 0,
        });
      }
    }
    load().catch((err) => active && setError(err.message || "Could not load admin statistics.")).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [user, isAdmin]);

  if (isChecking || loading) return <main className={styles.loading}>Loading administrator dashboard...</main>;
  if (loadError || error) return <main className={styles.loading}><p className={styles.error}>{(loadError || error).message || error}</p></main>;
  if (!isAdmin || !profile) return null;

  return <DashboardShell title="Admin dashboard" eyebrow="PLATFORM CONTROL CENTER" profile={profile} roleLabel="Administrator" navItems={[{href:"/admin/dashboard",label:"Overview",icon:"⌂"},{href:"/admin/verifications",label:"Landlord verification",icon:"✓"},{href:"/admin/fraud",label:"Fraud alerts",icon:"⚑"},{href:"/admin/reports",label:"Tenant reports",icon:"▤"},{href:"/properties",label:"Browse listings",icon:"⌕"}]}>
    <div className={styles.sectionTitle}><div><p>PLATFORM OVERVIEW</p><h2>RentCheck at a glance</h2></div></div>
    <section className={styles.grid}>
      <Stat label="Registered users" value={stats.users} note="Profiles on the platform" />
      <Stat label="Tenant roles" value={stats.tenants} note="Users registered as tenants" />
      <Stat label="Advertisers" value={stats.advertisers} note="Users who can publish listings" />
      <Stat label="Property listings" value={stats.listings} note="All listings in the database" />
      <Stat label="Flagged properties" value={stats.flagged} note="Require fraud review" />
      <Stat label="Pending verifications" value={stats.verifications} note="Waiting for administrator review" />
    </section>
    <div className={styles.sectionTitle}><div><p>REVIEW CENTER</p><h2>Tasks that need attention</h2></div></div>
    <section className={styles.cards}>
      <article className={styles.card}><h3>Landlord verification</h3><p>Review identity and property authorization documents submitted by advertisers. Approve or reject requests after checking the evidence.</p><Link className={styles.action} href="/admin/verifications">Open verification queue →</Link></article>
      <article className={styles.card}><h3>Tenant reports</h3><p>Investigate tenant complaints, review submitted evidence, and record decisions with an audit trail.</p><Link className={styles.action} href="/admin/reports">Open report queue →</Link></article>
      <article className={styles.card}><h3>Fraud alerts</h3><p>Investigate properties flagged by the image similarity screening process. A similarity match is a warning signal, not proof of fraud.</p><Link className={styles.action} href="/admin/fraud">Investigate flagged listings →</Link></article>
    </section>
  </DashboardShell>;
}

function Stat({ label, value, note }) {
  return <article className={styles.stat}><span>{label}</span><strong>{value.toLocaleString()}</strong><small>{note}</small></article>;
}
