"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { clearRememberedAccount } from "@/lib/accountFallback";
import { supabase } from "@/lib/supabaseClient";
import BackButton from "../BackButton";
import styles from "./DashboardShell.module.css";

export default function DashboardShell({
  title, eyebrow, profile, roleLabel, navItems, children, showWelcome = true, isAuthenticated = true, hideLoginPrompts = false, hasSession = true, dashboardHref = "/dashboard",
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [logoutError, setLogoutError] = useState("");
  const [isSigningOut, setIsSigningOut] = useState(false);
  const isVisitor = roleLabel === "Visitor";
  const isGuest = !isAuthenticated;
  const roleTheme = roleLabel === "Administrator"
    ? styles.adminTheme
    : roleLabel === "Tenant"
      ? styles.tenantTheme
      : isVisitor
        ? styles.visitorTheme
        : styles.advertiserTheme;
  const firstName = profile?.full_name?.trim()?.split(/\s+/)[0] || "there";

  async function signOut() {
    setLogoutError("");
    setIsSigningOut(true);
    try {
      // A remembered-account fallback has no live session to revoke;
      // signing out just forgets it.
      if (hasSession) {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      }
      clearRememberedAccount();
      router.replace("/login");
    } catch (error) {
      setLogoutError(error.message || "Could not sign out. Please try again.");
      setIsSigningOut(false);
    }
  }

  return (
    <div className={`${styles.shell} ${roleTheme}`} data-role={roleLabel}>
      <aside className={styles.sidebar}>
        {hideLoginPrompts && isGuest ? (
          <BackButton className={`${styles.brand} ${styles.brandButton}`} fallbackHref="/login"><span className={styles.brandMark}>R</span><span>Rent<span className={styles.accent}>Check</span></span></BackButton>
        ) : (
          <Link href={isGuest ? "/login" : dashboardHref} className={styles.brand}><span className={styles.brandMark}>R</span><span>Rent<span className={styles.accent}>Check</span></span></Link>
        )}
        <p className={styles.navCaption}>{isGuest ? "RENTCHECK" : "WORKSPACE"}</p>
        <nav className={styles.nav} aria-label="Workspace navigation">
          {navItems.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.navLink} ${isActive ? styles.navActive : ""}`}
                aria-current={isActive ? "page" : undefined}
              >
                <span aria-hidden="true">{item.icon}</span>{item.label}
              </Link>
            );
          })}
        </nav>
        <div className={styles.sidebarBottom}>
          <div className={styles.helpCard}>
            <strong>{helpTitle(roleLabel)}</strong>
            <p>{helpMessage(roleLabel)}</p>
            {hideLoginPrompts && isGuest ? (
              <BackButton className={styles.helpBack} fallbackHref="/login">← Back</BackButton>
            ) : (
              <Link href={helpHref(roleLabel)}>{helpLink(roleLabel)} →</Link>
            )}
          </div>
          {isGuest ? (
            hideLoginPrompts ? null : <Link className={styles.signIn} href="/login">Log in / Register</Link>
          ) : (
            <>
              {logoutError && <p className={styles.logoutError} role="alert">{logoutError}</p>}
              <button className={styles.signOut} onClick={signOut} disabled={isSigningOut}>
                ↪ <span>{isSigningOut ? "Signing out..." : "Sign out"}</span>
              </button>
            </>
          )}
        </div>
      </aside>
      <div className={styles.main}>
        <header className={styles.topbar}>
          <div><p className={styles.eyebrow}>{eyebrow}</p><h1>{title}</h1></div>
          {isGuest ? (
            hideLoginPrompts ? null : <Link className={styles.topbarSignIn} href="/login">Log in / Register</Link>
          ) : (
            <div className={styles.user}><span className={styles.avatar}>{firstName.charAt(0).toUpperCase()}</span><span><strong>{profile?.full_name || "RentCheck user"}</strong><small>{roleLabel}</small></span></div>
          )}
        </header>
        {showWelcome && (
          <section className={styles.welcome}><div><p>WELCOME BACK</p><h2>Hello, {firstName} <span>👋</span></h2><small>{welcomeMessage(roleLabel)}</small></div><span className={styles.watermark}>R</span></section>
        )}
        {children}
        <footer className={styles.footer}>RentCheck · Helping make rental decisions more informed.</footer>
      </div>
    </div>
  );
}

function welcomeMessage(role) {
  if (role === "Administrator") return "Monitor platform activity and review items that need attention.";
  if (role === "Visitor") return "Browse verified rental listings and find a place that fits your needs.";
  if (role.includes("Advertiser")) return "Manage your rental listings and keep your information up to date.";
  return "Discover rental properties and make more informed rental decisions.";
}

function helpTitle(role) {
  if (role === "Administrator") return "Review center";
  if (role === "Visitor") return "Rent with confidence";
  if (role.includes("Advertiser")) return "Build renter trust";
  return "Rent safely";
}

function helpMessage(role) {
  if (role === "Administrator") return "Review submitted evidence and resolve platform safety tasks.";
  if (role === "Visitor") return "Check advertiser verification and listing details before making a decision.";
  if (role.includes("Advertiser")) return "Verify your identity and keep listing details accurate.";
  return "Review listing details and verification information before making payments.";
}

function helpHref(role) {
  if (role === "Administrator") return "/admin/verifications";
  if (role === "Visitor") return "/login";
  if (role.includes("Advertiser")) return "/verification";
  return "/properties";
}

function helpLink(role) {
  if (role === "Administrator") return "Open review queue";
  if (role === "Visitor") return "Create an account";
  if (role.includes("Advertiser")) return "Manage verification";
  return "Browse properties";
}
