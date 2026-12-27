// The dashboard for the role a person is logged in as. When someone has
// several roles, the workspace they were last using (preferredRole)
// wins, so going back from browsing a property returns them to the
// dashboard they came from.
export function dashboardPathFor(account) {
  const roles = account?.roles || [];
  const preferred = account?.preferredRole;
  if (preferred && roles.includes(preferred)) return pathForRole(preferred);
  if (roles.includes("admin")) return "/admin/dashboard";
  if (roles.includes("advertiser")) return "/dashboard";
  if (roles.includes("tenant")) return "/tenant/dashboard";
  return "/dashboard";
}

export function pathForRole(role) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "tenant") return "/tenant/dashboard";
  return "/dashboard"; // advertiser
}
