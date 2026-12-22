"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import useRequireLogin from "@/hooks/useRequireLogin";
import { fetchMyAccount } from "@/lib/accountService";
import DashboardShell from "./dashboards/DashboardShell";
import styles from "./dashboards/DashboardShell.module.css";

const TITLES = {
  "/admin/dashboard": "Admin dashboard",
  "/admin/verifications": "Landlord verification",
  "/admin/fraud": "Fraud alerts",
  "/admin/reports": "Tenant reports",
  "/tenant/dashboard": "Tenant dashboard",
  "/tenant/reports": "My reports",
  "/dashboard": "Dashboard",
  "/my-properties": "My properties",
  "/my-properties/new": "Add a property",
  "/verification": "Advertiser verification",
};

export default function WorkspaceLayout({ role, children }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isCheckingLogin } = useRequireLogin();
  const [account, setAccount] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!user || isCheckingLogin) return;
    let active = true;
    setError("");

    fetchMyAccount(user.id)
      .then((result) => {
        if (!active) return;
        if (!result.roles.includes(role)) {
          router.replace(destinationForRoles(result.roles));
          return;
        }
        setAccount(result);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || "Could not load your workspace.");
      });

    return () => { active = false; };
  }, [user, isCheckingLogin, role, router, attempt]);

  if (isCheckingLogin || (!account && !error)) {
    return <main className={styles.loading}>Loading your workspace...</main>;
  }
  if (error) {
    return (
      <main className={styles.loading}>
        <p className={styles.error}>{error}</p>
        <button className={styles.retryButton} type="button" onClick={() => setAttempt((value) => value + 1)}>
          Try again
        </button>
      </main>
    );
  }
  if (!account) return null;

  const roleLabel = role === "admin" ? "Administrator" : role === "tenant" ? "Tenant" : "Landlord / Advertiser";
  const navItems = navigationFor(role, account.roles);
  const title = TITLES[pathname] || (pathname.endsWith("/edit") ? "Edit property" : roleLabel);

  return (
    <DashboardShell
      title={title}
      eyebrow={role === "admin" ? "PLATFORM CONTROL CENTER" : "YOUR RENTCHECK SPACE"}
      profile={account.profile}
      roleLabel={roleLabel}
      navItems={navItems}
    >
      {children}
    </DashboardShell>
  );
}

function destinationForRoles(roles) {
  if (roles.includes("admin")) return "/admin/dashboard";
  if (roles.includes("advertiser")) return "/dashboard";
  if (roles.includes("tenant")) return "/tenant/dashboard";
  return "/onboarding";
}

function navigationFor(role, roles) {
  if (role === "admin") {
    return [
      { href: "/admin/dashboard", label: "Overview", icon: "⌂" },
      { href: "/admin/verifications", label: "Landlord verification", icon: "✓" },
      { href: "/admin/fraud", label: "Fraud alerts", icon: "⚑" },
      { href: "/admin/reports", label: "Tenant reports", icon: "▤" },
      { href: "/properties", label: "Browse listings", icon: "⌕" },
    ];
  }
  if (role === "tenant") {
    const items = [
      { href: "/tenant/dashboard", label: "Overview", icon: "⌂" },
      { href: "/properties", label: "Browse properties", icon: "⌕" },
      { href: "/tenant/reports", label: "My reports", icon: "⚑" },
    ];
    if (roles.includes("advertiser")) {
      items.push({ href: "/my-properties", label: "My properties", icon: "▤" });
    }
    return items;
  }

  const items = [
    { href: "/dashboard", label: "Overview", icon: "⌂" },
    { href: "/my-properties", label: "My properties", icon: "▤" },
    { href: "/verification", label: "Advertiser verification", icon: "✓" },
    { href: "/properties", label: "Browse properties", icon: "⌕" },
  ];
  if (roles.includes("tenant")) {
    items.splice(1, 0, { href: "/tenant/dashboard", label: "Tenant dashboard", icon: "⌕" });
  }
  return items;
}
