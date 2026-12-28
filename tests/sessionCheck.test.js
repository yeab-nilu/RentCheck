import test from "node:test";
import assert from "node:assert/strict";
import { waitForSession } from "../src/lib/sessionCheck.js";

const noSleep = async () => {};

test("a session that appears while restoring is found, not treated as logged out", async () => {
  let calls = 0;
  const getSession = async () => {
    calls += 1;
    return { data: { session: calls >= 3 ? { user: { id: "u1" } } : null } };
  };
  const session = await waitForSession(getSession, { sleep: noSleep });
  assert.equal(session.user.id, "u1");
  assert.equal(calls, 3);
});

test("a genuinely logged-out visitor still gets no session", async () => {
  let calls = 0;
  const getSession = async () => {
    calls += 1;
    return { data: { session: null } };
  };
  const session = await waitForSession(getSession, { attempts: 4, sleep: noSleep });
  assert.equal(session, null);
  assert.equal(calls, 4);
});

test("an existing session is returned immediately", async () => {
  const getSession = async () => ({ data: { session: { user: { id: "u2" } } } });
  const session = await waitForSession(getSession, { sleep: noSleep });
  assert.equal(session.user.id, "u2");
});
