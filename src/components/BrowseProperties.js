"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchPublishedProperties } from "@/lib/propertyService";
import { PROPERTY_TYPES, formatRent, propertyTypeLabel } from "@/lib/propertyOptions";
import useAccountIdentity from "@/hooks/useAccountIdentity";
import { navigationFor } from "@/lib/workspaceNavigation";
import DashboardShell from "./dashboards/DashboardShell";
import { fetchSavedPropertyIds } from "@/lib/savedPropertyService";
import SavePropertyButton from "./SavePropertyButton";
import { useWorkspaceAccount } from "./AccountContext";
import styles from "./BrowseProperties.module.css";

const EMPTY_FILTERS = {
  city: "Addis Ababa",
  neighborhood: "",
  propertyType: "",
  minRent: "",
  maxRent: "",
  bedrooms: "",
};

// The same listings for everyone, but each role browses inside its own
// workspace page (tenant / advertiser / admin), so navigation, the back
// button, and role-only actions (saving) belong to that role.
// workspaceRole is set by the role pages; the shared /properties page
// leaves it null and derives the role from the signed-in account.
export default function BrowseProperties({ workspaceRole = null }) {
  const workspace = useWorkspaceAccount();
  // Inside a role workspace the layout already authenticated the user;
  // do not check the session a second time here.
  const identity = useAccountIdentity(!workspaceRole);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savedIds, setSavedIds] = useState(new Set());

  function updateField(event) {
    setFilters((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function loadProperties(nextFilters = filters) {
    setLoading(true);
    setError("");
    try {
      const results = await fetchPublishedProperties(nextFilters);
      setProperties(results);
    } catch (err) {
      setError(err.message || "Could not load properties.");
    } finally {
      setLoading(false);
    }
  }

  const accountRoles = workspace?.account?.roles || identity.account?.roles || [];
  const effectiveRole = workspaceRole
    || (accountRoles.includes("tenant") && !accountRoles.includes("admin") && !accountRoles.includes("advertiser") ? "tenant" : null);
  const canSave = effectiveRole === "tenant" && Boolean(workspace?.user?.id || (identity.hasSession && identity.user?.id));
  useEffect(() => {
    if (!canSave) return;
    fetchSavedPropertyIds().then(setSavedIds).catch(() => {});
  }, [canSave]);

  useEffect(() => {
    loadProperties(EMPTY_FILTERS);
    // Load the initial public listings once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(event) {
    event.preventDefault();
    loadProperties();
  }

  function clearFilters() {
    setFilters({ ...EMPTY_FILTERS, city: "" });
    loadProperties({ ...EMPTY_FILTERS, city: "" });
  }

  if (!workspaceRole && identity.status === "checking") {
    return <main className={styles.identityLoading}>Loading your RentCheck workspace...</main>;
  }

  const isAuthenticated = Boolean(workspaceRole) || identity.status === "authenticated";
  const roles = accountRoles;
  // Fall back to the workspace role this account was last using, so
  // coming to properties (and back) keeps the first logged-in account's
  // navigation and theme instead of switching roles.
  const preferredRole = identity.account?.preferredRole;
  const role = workspaceRole
    ? workspaceRole
    : preferredRole && roles.includes(preferredRole)
    ? preferredRole
    : roles.includes("admin") ? "admin" : roles.includes("advertiser") ? "advertiser" : roles.includes("tenant") ? "tenant" : null;
  const roleLabel = role === "admin"
    ? "Administrator"
    : role === "advertiser"
      ? roles.includes("tenant") ? "Advertiser & tenant" : "Landlord / Advertiser"
      : role === "tenant"
        ? "Tenant"
        : isAuthenticated ? "Member" : "Visitor";
  const navItems = role
    ? navigationFor(role, roles)
    : isAuthenticated
      ? [
          { href: "/onboarding", label: "Complete setup", icon: "◉" },
          { href: "/properties", label: "Browse properties", icon: "⌕" },
        ]
      : [
          { href: "/properties", label: "Browse properties", icon: "⌕" },
        ];

  const content = (
      <main className={styles.page}>
        {workspaceRole && (
          <p>
            <Link
              className={styles.detailsLink}
              href={workspaceRole === "admin" ? "/admin/dashboard" : workspaceRole === "tenant" ? "/tenant/dashboard" : "/dashboard"}
            >
              ← Back to my home page
            </Link>
          </p>
        )}
        {identity.error && <p className={styles.error} role="alert">{identity.error}</p>}
        <section className={styles.intro}>
          <p className={styles.eyebrow}>RENT WITH MORE CONFIDENCE</p>
          <h2>Find a place that feels right.</h2>
          <p>Explore available rentals and review the listing information before contacting the advertiser.</p>
        </section>

        <form className={styles.filters} onSubmit={handleSubmit}>
          <div className={styles.filterGrid}>
            <label>City
              <input name="city" value={filters.city} onChange={updateField} placeholder="e.g. Addis Ababa" />
            </label>
            <label>Neighborhood
              <input name="neighborhood" value={filters.neighborhood} onChange={updateField} placeholder="e.g. Bole" />
            </label>
            <label>Property type
              <select name="propertyType" value={filters.propertyType} onChange={updateField}>
                <option value="">All types</option>
                {PROPERTY_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
              </select>
            </label>
            <label>Bedrooms
              <select name="bedrooms" value={filters.bedrooms} onChange={updateField}>
                <option value="">Any</option>
                {[0, 1, 2, 3, 4, 5].map((number) => <option key={number} value={number}>{number === 0 ? "Studio / room" : number}</option>)}
              </select>
            </label>
            <label>Minimum rent (ETB)
              <input name="minRent" type="number" min="0" value={filters.minRent} onChange={updateField} placeholder="No minimum" />
            </label>
            <label>Maximum rent (ETB)
              <input name="maxRent" type="number" min="0" value={filters.maxRent} onChange={updateField} placeholder="No maximum" />
            </label>
          </div>
          <div className={styles.filterActions}>
            <button type="submit" disabled={loading}>{loading ? "Searching..." : "Search properties"}</button>
            <button type="button" className={styles.clearButton} onClick={clearFilters}>Clear filters</button>
          </div>
        </form>

        <section className={styles.results}>
          <div className={styles.resultsHeading}>
            <h2>Available properties</h2>
            {!loading && <span>{properties.length} found</span>}
          </div>

          {error && <p className={styles.error} role="alert">{error}</p>}
          {loading ? <p className={styles.empty}>Loading listings...</p> : null}
          {!loading && !error && properties.length === 0 && (
            <div className={styles.empty}>
              <h3>No properties found</h3>
              <p>Try another neighborhood or remove some filters.</p>
            </div>
          )}

          <div className={styles.cards}>
            {properties.map((property) => (
              <article className={styles.card} key={property.id}>
                <Link href={`/properties/${property.id}`} className={styles.imageLink}>
                  {property.coverPhotoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={property.coverPhotoUrl} alt={property.title} />
                  ) : <div className={styles.noPhoto}>Photo unavailable</div>}
                </Link>
                <div className={styles.cardBody}>
                  <div className={styles.cardTop}>
                    <span className={styles.type}>{propertyTypeLabel(property.property_type)}</span>
                    <span className={property.verification_status === "verified" ? styles.verified : styles.unverified}>
                      {property.verification_status === "verified" ? "Verified listing" : "Not verified"}
                    </span>
                  </div>
                  <h3><Link href={`/properties/${property.id}`}>{property.title}</Link></h3>
                  <p className={styles.location}>{property.neighborhood}, {property.city}</p>
                  <strong className={styles.rent}>{formatRent(property.monthly_rent_etb)}</strong>
                  <p className={styles.meta}>{property.bedrooms} bed · {property.bathrooms} bath{property.size_sqm ? ` · ${property.size_sqm} m²` : ""}</p>
                  <div className={styles.cardActions}>
                    <Link className={styles.detailsLink} href={`/properties/${property.id}`}>View details →</Link>
                    {role === "tenant" && (
                      <SavePropertyButton
                        tenantId={canSave ? (workspace?.user?.id || identity.user.id) : null}
                        propertyId={property.id}
                        initialSaved={savedIds.has(property.id)}
                        className={styles.saveButton}
                        blockedReason="Your login session has expired. Sign in again to save properties."
                      />
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
  );

  // Inside a role workspace the layout already provides the shell
  // (sidebar, navigation, back to that role's home page).
  if (workspaceRole) return content;

  return (
    <DashboardShell
      title="Browse rental properties"
      eyebrow="RENTCHECK LISTINGS"
      profile={identity.account?.profile}
      roleLabel={roleLabel}
      navItems={navItems}
      showWelcome={false}
      isAuthenticated={isAuthenticated}
      hideLoginPrompts
      hasSession={identity.hasSession}
      homeHref={
        role === "admin" ? "/admin/dashboard"
        : role === "tenant" ? "/tenant/dashboard"
        : role === "advertiser" ? "/dashboard"
        : "/login"
      }
    >
      {content}
    </DashboardShell>
  );
}
