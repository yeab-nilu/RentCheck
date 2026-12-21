"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import styles from "./DashboardShell.module.css";

export default function DashboardShell({ title, eyebrow, profile, roleLabel, navItems, children }) {
  const router = useRouter();
  const pathname = usePathname();
  const roleTheme = roleLabel === "Administrator" ? styles.adminTheme : roleLabel === "Tenant" ? styles.tenantTheme : styles.advertiserTheme;
  const firstName = profile?.full_name?.trim()?.split(/\s+/)[0] || "there";

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <div className={`${styles.shell} ${roleTheme}`} data-role={roleLabel}>
      <aside className={styles.sidebar}>
        <Link href="/dashboard" className={styles.brand}><span className={styles.brandMark}>R</span><span>Rent<span className={styles.accent}>Check</span></span></Link>
        <p className={styles.navCaption}>WORKSPACE</p>
        <nav className={styles.nav}>
          {navItems.map((item) => <Link key={item.href} href={item.href} className={`${styles.navLink} ${pathname === item.href ? styles.navActive : ""}`}><span>{item.icon}</span>{item.label}</Link>)}
        </nav>
        <div className={styles.sidebarBottom}>
          <div className={styles.helpCard}><strong>Rent safely</strong><p>Review listing details and verification information before making payments.</p><Link href="/properties">Browse properties →</Link></div>
          <button className={styles.signOut} onClick={signOut}>↪ <span>Sign out</span></button>
        </div>
      </aside>
      <main className={styles.main}>
        <header className={styles.topbar}><div><p className={styles.eyebrow}>{eyebrow}</p><h1>{title}</h1></div><div className={styles.user}><span className={styles.avatar}>{firstName.charAt(0).toUpperCase()}</span><span><strong>{profile?.full_name || "RentCheck user"}</strong><small>{roleLabel}</small></span></div></header>
        <section className={styles.welcome}><div><p>WELCOME BACK</p><h2>Hello, {firstName} <span>👋</span></h2><small>{welcomeMessage(roleLabel)}</small></div><span className={styles.watermark}>R</span></section>
        {children}
        <footer className={styles.footer}>RentCheck · Helping make rental decisions more informed.</footer>
      </main>
    </div>
  );
}

function welcomeMessage(role) {
  if (role === "Administrator") return "Monitor platform activity and review items that need attention.";
  if (role === "Landlord / Advertiser") return "Manage your rental listings and keep your information up to date.";
  return "Discover rental properties and make more informed rental decisions.";
}
