// Where to send someone after login. Only internal paths are allowed,
// so a crafted ?next= link can never bounce a person to another site
// right after they enter their login code.
export function safeNextPath(next) {
  if (typeof next !== "string") return "/dashboard";
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/dashboard";
  if (next === "/" || next === "/login" || next.startsWith("/login?")) return "/dashboard";
  return next;
}

export function loginUrlFor(pathname) {
  if (!pathname || pathname === "/" || pathname === "/login") return "/login";
  return `/login?next=${encodeURIComponent(pathname)}`;
}
