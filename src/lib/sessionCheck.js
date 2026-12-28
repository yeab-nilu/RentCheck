// Right after login, or while the browser is restoring a stored
// session, Supabase can briefly report "no session" even though the
// person is logged in. Redirecting on that first answer bounced
// people from "Preparing your dashboard..." straight back to login.
// So: keep checking for a short while, and only conclude "logged
// out" when every check comes back empty.
export async function waitForSession(getSession, { attempts = 10, delayMs = 200, sleep } = {}) {
  const pause = sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const { data } = await getSession();
    if (data?.session) return data.session;
    if (attempt < attempts - 1) await pause(delayMs);
  }
  return null;
}
