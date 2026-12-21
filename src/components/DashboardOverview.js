"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useRequireLogin from "@/hooks/useRequireLogin";
import { supabase } from "@/lib/supabaseClient";
import { fetchMyAccount } from "@/lib/accountService";
import { fetchMyProperties } from "@/lib/propertyService";
import styles from "./DashboardOverview.module.css";

export default function DashboardOverview() {
  const router = useRouter();
  const { user, isCheckingLogin } = useRequireLogin();
  const [account, setAccount] = useState(null);
  const [properties, setProperties] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    let active = true;

    async function loadDashboard() {
      try {
        const result = await fetchMyAccount(user.id);
        if (!active) return;

        if (!result.isOnboarded) {
          router.replace("/onboarding");
          return;
        }

        if (result.roles.includes("admin")) {
          router.replace("/admin/dashboard");
          return;
        }
        if (!result.roles.includes("advertiser") && result.roles.includes("tenant")) {
          router.replace("/tenant/dashboard");
          return;
        }
        if (!result.roles.includes("advertiser")) {
          router.replace("/onboarding");
          return;
        }
        setAccount(result);
        const listings = await fetchMyProperties(user.id);
        if (active) setProperties(listings);
      } catch (loadError) {
        if (active) setError(loadError.message || "We could not load your dashboard.");
      } finally {
        if (active) setLoadingData(false);
      }
    }

    loadDashboard();
    return () => { active = false; };
  }, [user, router]);

  async function handleLogOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  const stats = useMemo(() => ({
    total: properties.length,
    active: properties.filter((item) => item.listing_status === "active").length,
    flagged: properties.filter((item) => item.verification_status === "flagged").length,
    pending: properties.filter((item) => item.verification_status === "unverified").length,
  }), [properties]);

  if (isCheckingLogin || loadingData) {
    return <main className={styles.loading}><div className={styles.loader} /><p>Preparing your RentCheck dashboard...</p></main>;
  }

  if (error) {
    return <main className={styles.loading}><p className={styles.error}>{error}</p><button className={styles.primaryButton} onClick={() => window.location.reload()}>Try again</button></main>;
  }

  if (!account) return null;

  const { profile, roles, advertiserProfile } = account;
  const firstName = profile?.full_name?.trim()?.split(/\s+/)[0] || "there";
  const isAdvertiser = roles.includes("advertiser");
  const isTenant = roles.includes("tenant");

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link href="/dashboard" className={styles.brand}>
          <span className={styles.brandMark}>R</span>
          <span>Rent<span className={styles.brandAccent}>Check</span></span>
        </Link>

        <div className={styles.navLabel}>WORKSPACE</div>
        <nav className={styles.nav}>
          <Link href="/dashboard" className={`${styles.navLink} ${styles.navActive}`}><span>⌂</span> Overview</Link>
          <Link href="/properties" className={styles.navLink}><span>⌕</span> Browse properties</Link>
          <Link href="/my-properties" className={styles.navLink}><span>▤</span> My listings</Link>
          <Link href="/verification" className={styles.navLink}><span>✓</span> Verification</Link>
          {isTenant && <Link href="/tenant/dashboard" className={styles.navLink}><span>⌕</span> Tenant dashboard</Link>}
        </nav>

        <div className={styles.sidebarBottom}>
          <div className={styles.helpCard}>
            <span className={styles.helpIcon}>?</span>
            <strong>Need a hand?</strong>
            <p>Explore listings carefully and report anything suspicious.</p>
            <Link href="/properties">Explore properties →</Link>
          </div>
          <button className={styles.logoutButton} onClick={handleLogOut}><span>↪</span> Sign out</button>
        </div>
      </aside>

      <main className={styles.main}>
        <header className={styles.topbar}>
          <div>
            <p className={styles.eyebrow}>YOUR RENTCHECK SPACE</p>
            <h1>Dashboard</h1>
          </div>
          <div className={styles.accountChip}>
            <div className={styles.avatar}>{firstName.charAt(0).toUpperCase()}</div>
            <div><strong>{profile?.full_name || "RentCheck user"}</strong><span>Landlord / Advertiser</span></div>
          </div>
        </header>

        <section className={styles.welcome}>
          <div>
            <p className={styles.welcomeEyebrow}>WELCOME BACK</p>
            <h2>Hello, {firstName} <span>👋</span></h2>
            <p>Find a place you can trust, or manage your rental listings with confidence.</p>
          </div>
          <Link href={isAdvertiser ? "/my-properties/new" : "/properties"} className={styles.welcomeAction}>
            {isAdvertiser ? "+ Add a property" : "Explore properties"} <span>→</span>
          </Link>
          <div className={styles.welcomePattern} aria-hidden="true">R</div>
        </section>

        {isAdvertiser && (
          <>
            <div className={styles.sectionHeading}>
              <div><p className={styles.eyebrow}>LISTING PERFORMANCE</p><h2>Your properties</h2></div>
              <Link href="/my-properties" className={styles.viewAll}>View all listings →</Link>
            </div>

            <section className={styles.statsGrid}>
              <StatCard label="Total listings" value={stats.total} icon="▤" tone="blue" note="Properties you've added" />
              <StatCard label="Published" value={stats.active} icon="↗" tone="green" note="Visible to renters" />
              <StatCard label="Needs attention" value={stats.flagged} icon="⚑" tone="orange" note="Listings flagged for review" />
              <StatCard label="Not verified" value={stats.pending} icon="◷" tone="purple" note="Verification not completed" />
            </section>

            <section className={styles.contentGrid}>
              <div className={styles.panel}>
                <div className={styles.panelHeader}><div><h3>Recent listings</h3><p>Your latest property activity</p></div><Link href="/my-properties">See all</Link></div>
                {properties.length === 0 ? (
                  <div className={styles.emptyState}><span>⌂</span><strong>No properties yet</strong><p>Add your first rental property to get started.</p><Link href="/my-properties/new" className={styles.primaryButton}>Create a listing</Link></div>
                ) : (
                  <div className={styles.recentList}>
                    {properties.slice(0, 4).map((property) => (
                      <div className={styles.recentItem} key={property.id}>
                        {property.coverPhotoUrl ? <img src={property.coverPhotoUrl} alt="" /> : <div className={styles.photoPlaceholder}>⌂</div>}
                        <div className={styles.recentDetails}><strong>{property.title}</strong><span>{property.neighborhood}, {property.city}</span><small>{Number(property.monthly_rent_etb).toLocaleString()} ETB / month</small></div>
                        <span className={`${styles.status} ${property.verification_status === "flagged" ? styles.statusWarning : property.listing_status === "active" ? styles.statusGood : styles.statusNeutral}`}>
                          {property.verification_status === "flagged" ? "Review needed" : property.listing_status === "active" ? "Published" : property.listing_status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className={styles.panel}>
                <div className={styles.panelHeader}><div><h3>Verification status</h3><p>Build trust with renters</p></div><span className={styles.shield}>✓</span></div>
                <div className={styles.verificationBody}>
                  <span className={`${styles.verificationPill} ${advertiserProfile?.verification_status === "verified" ? styles.statusGood : styles.statusNeutral}`}>
                    {humanize(advertiserProfile?.verification_status || "not submitted")}
                  </span>
                  <p>{advertiserProfile?.verification_status === "verified"
                    ? "Your advertiser account has been verified."
                    : advertiserProfile?.verification_status === "pending"
                      ? "Your documents are waiting for an administrator to review them."
                      : "Submit identity and property authorization documents to request verification."}</p>
                  <Link href="/verification" className={styles.secondaryButton}>
                    {advertiserProfile?.verification_status === "verified" ? "View verification" : "Manage verification"} →
                  </Link>
                </div>
              </div>
            </section>
          </>
        )}

        {isTenant && (
          <section className={styles.tenantPanel}>
            <div><p className={styles.eyebrow}>YOUR NEXT HOME</p><h2>Find a rental with more confidence.</h2><p>Compare available properties, review listing details and look for verification information before making a decision.</p><Link href="/properties" className={styles.primaryButton}>Browse rental properties →</Link></div>
            <div className={styles.tenantArt} aria-hidden="true">⌂</div>
          </section>
        )}


        <footer className={styles.footer}>RentCheck · Helping make rental decisions more informed.</footer>
      </main>
    </div>
  );
}

function StatCard({ label, value, icon, tone, note }) {
  return <article className={styles.statCard}><div className={`${styles.statIcon} ${styles[tone]}`}>{icon}</div><p>{label}</p><strong>{value}</strong><span>{note}</span></article>;
}

function humanize(value) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
