import test from "node:test";
import assert from "node:assert/strict";
import {
  accountFromRemembered,
  clearRememberedAccount,
  readRememberedAccount,
  rememberFirstLoggedInAccount,
  rememberLoggedInAccount,
} from "../src/lib/accountFallback.js";

function fakeStorage() {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
  };
}

const tenantAccount = {
  profile: { id: "user-1", phone: "+251911234567", full_name: "Yeabsera Nilu" },
  roles: ["tenant"],
  advertiserProfile: null,
  isOnboarded: true,
};

test("remembers the first logged-in account without storing the phone number", () => {
  const storage = fakeStorage();
  const remembered = rememberFirstLoggedInAccount("user-1", tenantAccount, {
    storage,
    preferredRole: "tenant",
    now: 1000,
  });

  assert.equal(remembered.userId, "user-1");
  assert.equal(remembered.profile.full_name, "Yeabsera Nilu");
  assert.equal(remembered.profile.phone, undefined);
  assert.deepEqual(remembered.roles, ["tenant"]);
  assert.equal(remembered.preferredRole, "tenant");
  assert.deepEqual(accountFromRemembered(readRememberedAccount(storage, 2000)).roles, ["tenant"]);
});

test("a different account does not silently replace the first one", () => {
  const storage = fakeStorage();
  rememberFirstLoggedInAccount("user-1", tenantAccount, { storage, now: 1000 });

  const remembered = rememberFirstLoggedInAccount("user-2", {
    profile: { id: "user-2", full_name: "Someone Else" },
    roles: ["advertiser"],
  }, { storage, now: 2000 });

  assert.equal(remembered.userId, "user-1");
  assert.equal(readRememberedAccount(storage, 3000).userId, "user-1");
});

test("the same account can refresh its workspace role, keeping the first login time", () => {
  const storage = fakeStorage();
  const bothRoles = { ...tenantAccount, roles: ["tenant", "advertiser"] };
  rememberFirstLoggedInAccount("user-1", bothRoles, { storage, preferredRole: "tenant", now: 1000 });
  const remembered = rememberFirstLoggedInAccount("user-1", bothRoles, {
    storage,
    preferredRole: "advertiser",
    now: 5000,
  });

  assert.equal(remembered.preferredRole, "advertiser");
  assert.equal(remembered.savedAt, 1000);
});

test("a live workspace for another account replaces a stale fallback", () => {
  const storage = fakeStorage();
  rememberFirstLoggedInAccount("user-1", tenantAccount, { storage, now: 1000 });
  const remembered = rememberLoggedInAccount("user-2", {
    profile: { id: "user-2", full_name: "New Account" },
    roles: ["advertiser"],
  }, { storage, preferredRole: "advertiser", now: 2000 });

  assert.equal(remembered.userId, "user-2");
  assert.equal(remembered.preferredRole, "advertiser");
});

test("expired, malformed and cleared fallbacks read back as nothing", () => {
  const storage = fakeStorage();
  rememberFirstLoggedInAccount("user-1", tenantAccount, { storage, now: 1000 });
  assert.equal(readRememberedAccount(storage, 1000 + 31 * 24 * 60 * 60 * 1000), null);

  storage.setItem("rentcheck:first-logged-in-account", "not json");
  assert.equal(readRememberedAccount(storage, 2000), null);

  rememberFirstLoggedInAccount("user-1", tenantAccount, { storage, now: 1000 });
  clearRememberedAccount(storage);
  assert.equal(readRememberedAccount(storage, 2000), null);
});

test("unknown roles are dropped from the remembered account", () => {
  const storage = fakeStorage();
  const remembered = rememberFirstLoggedInAccount("user-1", {
    profile: { id: "user-1", full_name: "Yeabsera" },
    roles: ["tenant", "superuser"],
  }, { storage, preferredRole: "superuser", now: 1000 });

  assert.deepEqual(remembered.roles, ["tenant"]);
  assert.equal(remembered.preferredRole, null);
});
