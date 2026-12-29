"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import useRequireLogin from "@/hooks/useRequireLogin";
import { fetchMyAccount } from "@/lib/accountService";
import { rememberLoggedInAccount } from "@/lib/accountFallback";
import { navigationFor } from "@/lib/workspaceNavigation";
import DashboardShell from "./dashboards/DashboardShell";
import { AccountContext } from "./AccountContext";
import styles from "./dashboards/DashboardShell.module.css";

const TITLES = {
  "/admin/dashboard": "Admin dashboard",
  "/admin/verifications": "Landlord verification",
  "/admin/fraud": "Fraud alerts",
  "/admin/reports": "Tenant reports",
  "/admin/chats": "Monitored chats",
  "/tenant/dashboard": "Tenant dashboard",
  "/tenant/reports": "My reports",
  "/tenant/saved": "Saved properties",
  "/tenant/profile": "My profile",
  "/tenant/safety": "Rental safety",
  "/tenant/properties": "Browse properties",
  "/admin/properties": "Browse listings",
  "/advertiser/properties": "Browse properties",
  "/dashboard": "Dashboard",
  "/messages": "Messages",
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
        const hasRequiredRole = role === "participant"
          ? !result.roles.includes("admin") && (result.roles.includes("tenant") || result.roles.includes("advertiser"))
          : result.roles.includes(role);
        if (!hasRequiredRole) {
          router.replace(destinationForRoles(result.roles));
          return;
        }
        // Remember this as the account (and workspace role) public
        // pages fall back to when the person browses properties.
        rememberLoggedInAccount(user.id, result, {
          preferredRole: role === "participant"
            ? result.roles.includes("tenant") ? "tenant" : "advertiser"
            : role,
        });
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

  const workspaceRole = role === "participant"
    ? account.roles.includes("tenant") ? "tenant" : "advertiser"
    : role;
  const roleLabel = workspaceRole === "admin" ? "Administrator" : workspaceRole === "tenant" ? "Tenant" : "Landlord / Advertiser";
  const navItems = navigationFor(workspaceRole, account.roles);
  const title = TITLES[pathname]
    || (pathname.startsWith("/messages/") ? "Messages" : null)
    || (pathname.startsWith("/admin/chats/") ? "Monitored chats" : null)
    || (pathname.endsWith("/edit") ? "Edit property" : roleLabel);

  return (
    <DashboardShell
      title={title}
      eyebrow={workspaceRole === "admin" ? "PLATFORM CONTROL CENTER" : "YOUR RENTCHECK SPACE"}
      profile={account.profile}
      roleLabel={roleLabel}
      navItems={navItems}
      showWelcome={!pathname.startsWith("/messages") && !pathname.startsWith("/admin/chats") && !pathname.endsWith("/properties")}
      homeHref={workspaceRole === "admin" ? "/admin/dashboard" : workspaceRole === "tenant" ? "/tenant/dashboard" : "/dashboard"}
    >
      <AccountContext.Provider value={{ user, account, workspaceRole }}>
        {children}
      </AccountContext.Provider>
    </DashboardShell>
  );
}

function destinationForRoles(roles) {
  if (roles.includes("admin")) return "/admin/dashboard";
  if (roles.includes("advertiser")) return "/dashboard";
  if (roles.includes("tenant")) return "/tenant/dashboard";
  return "/onboarding";
}
