// Remembers the first account that logged in on this browser, so public
// pages (home, properties, property details) can fall back to that account
// instead of suddenly treating the person as a visitor / asking them to
// log in again when they navigate back.
//
// This is a display/navigation fallback only. It never grants access:
// protected pages and messaging still require a real Supabase session.
// Only the name and roles needed to render the workspace chrome are kept
// (no phone number, no tokens), it expires, and signing out clears it.

export const ACCOUNT_FALLBACK_KEY = "rentcheck:first-logged-in-account";
export const ACCOUNT_FALLBACK_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const KNOWN_ROLES = ["admin", "advertiser", "tenant"];

function browserStorage(storage) {
  if (storage) return storage;
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function normalizeRememberedAccount(value, now = Date.now()) {
  if (!value || typeof value !== "object") return null;
  const userId = typeof value.userId === "string" ? value.userId.trim() : "";
  if (!userId) return null;

  const savedAt = Number(value.savedAt);
  if (!Number.isFinite(savedAt) || now - savedAt > ACCOUNT_FALLBACK_MAX_AGE_MS) return null;

  const roles = Array.isArray(value.roles)
    ? [...new Set(value.roles.filter((role) => KNOWN_ROLES.includes(role)))]
    : [];
  const fullName = typeof value.profile?.full_name === "string"
    ? value.profile.full_name.trim().slice(0, 120)
    : "";
  const preferredRole = KNOWN_ROLES.includes(value.preferredRole) && roles.includes(value.preferredRole)
    ? value.preferredRole
    : null;

  return {
    userId,
    profile: { id: userId, full_name: fullName || null },
    roles,
    preferredRole,
    isOnboarded: roles.length > 0,
    savedAt,
  };
}

export function readRememberedAccount(storage, now = Date.now()) {
  const store = browserStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(ACCOUNT_FALLBACK_KEY);
    if (!raw) return null;
    const remembered = normalizeRememberedAccount(JSON.parse(raw), now);
    if (!remembered) store.removeItem(ACCOUNT_FALLBACK_KEY);
    return remembered;
  } catch {
    return null;
  }
}

// Records `account` as the fallback. The first logged-in account wins:
// a different account never silently replaces it here (an explicit new
// login clears it first, and a live session for another user replaces it
// through `replaceRememberedAccount`). The same account may refresh its
// name/roles and the workspace role it was last using.
export function rememberFirstLoggedInAccount(userId, account, { storage, preferredRole, now = Date.now() } = {}) {
  const store = browserStorage(storage);
  if (!store || !userId || !account) return null;

  const existing = readRememberedAccount(store, now);
  if (existing && existing.userId !== userId) return existing;

  const remembered = normalizeRememberedAccount({
    userId,
    profile: account.profile,
    roles: account.roles,
    preferredRole: preferredRole || existing?.preferredRole || null,
    savedAt: existing?.savedAt || now,
  }, now);
  if (!remembered) return existing;
  try {
    store.setItem(ACCOUNT_FALLBACK_KEY, JSON.stringify(remembered));
  } catch {
    // Storage can be unavailable (private mode, quota). The live session
    // still works; there is simply no fallback to fall back to.
  }
  return remembered;
}

// For places that know the live logged-in account (its workspace): that
// account is the fallback, replacing a stale entry for someone else,
// while keeping the first-seen timestamp for the same account.
export function rememberLoggedInAccount(userId, account, options = {}) {
  const existing = readRememberedAccount(options.storage, options.now);
  if (existing && existing.userId !== userId) {
    return replaceRememberedAccount(userId, account, options);
  }
  return rememberFirstLoggedInAccount(userId, account, options);
}

export function replaceRememberedAccount(userId, account, options = {}) {
  clearRememberedAccount(options.storage);
  return rememberFirstLoggedInAccount(userId, account, options);
}

export function clearRememberedAccount(storage) {
  const store = browserStorage(storage);
  if (!store) return;
  try {
    store.removeItem(ACCOUNT_FALLBACK_KEY);
  } catch {
    // Nothing else to do: an unreadable store cannot be read back either.
  }
}

// The account shape the public pages render with, from a remembered entry.
export function accountFromRemembered(remembered) {
  if (!remembered) return null;
  return {
    profile: remembered.profile,
    roles: remembered.roles,
    advertiserProfile: null,
    isOnboarded: remembered.isOnboarded,
    preferredRole: remembered.preferredRole,
  };
}
