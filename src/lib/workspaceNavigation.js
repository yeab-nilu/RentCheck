export function navigationFor(role, roles = []) {
  if (role === "admin") {
    const items = [
      { href: "/admin/dashboard", label: "Overview", icon: "⌂" },
      { href: "/admin/verifications", label: "Landlord verification", icon: "✓" },
      { href: "/admin/fraud", label: "Fraud alerts", icon: "⚑" },
      { href: "/admin/reports", label: "Tenant reports", icon: "▤" },
      { href: "/admin/chats", label: "Monitored chats", icon: "✉" },
      { href: "/admin/properties", label: "Browse listings", icon: "⌕" },
    ];
    if (roles.includes("tenant")) {
      items.push(
        { href: "/tenant/dashboard", label: "Tenant dashboard", icon: "⌂" },
        { href: "/tenant/saved", label: "Saved properties", icon: "♥" },
        { href: "/tenant/profile", label: "My profile", icon: "◉" },
        { href: "/tenant/safety", label: "Rental safety", icon: "✓" },
      );
    }
    return items;
  }
  if (role === "tenant") {
    const items = [
      { href: "/tenant/dashboard", label: "Overview", icon: "⌂" },
      { href: "/tenant/properties", label: "Browse properties", icon: "⌕" },
      { href: "/tenant/saved", label: "Saved properties", icon: "♥" },
      { href: "/messages", label: "Messages", icon: "✉" },
      { href: "/tenant/reports", label: "My reports", icon: "⚑" },
      { href: "/tenant/profile", label: "My profile", icon: "◉" },
      { href: "/tenant/safety", label: "Rental safety", icon: "✓" },
    ];
    if (roles.includes("advertiser")) {
      items.push({ href: "/my-properties", label: "My properties", icon: "▤" });
    }
    return items;
  }

  const items = [
    { href: "/dashboard", label: "Overview", icon: "⌂" },
    { href: "/my-properties", label: "My properties", icon: "▤" },
    { href: "/messages", label: "Messages", icon: "✉" },
    { href: "/verification", label: "Advertiser verification", icon: "✓" },
    { href: "/advertiser/properties", label: "Browse properties", icon: "⌕" },
  ];
  if (roles.includes("tenant")) {
    items.splice(1, 0,
      { href: "/tenant/dashboard", label: "Tenant dashboard", icon: "⌂" },
      { href: "/tenant/saved", label: "Saved properties", icon: "♥" },
      { href: "/tenant/profile", label: "My profile", icon: "◉" },
      { href: "/tenant/safety", label: "Rental safety", icon: "✓" },
    );
  }
  return items;
}
