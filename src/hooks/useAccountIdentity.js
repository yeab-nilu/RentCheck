"use client";

import { useEffect, useRef, useState } from "react";
import { fetchMyAccount } from "@/lib/accountService";
import {
  accountFromRemembered,
  clearRememberedAccount,
  readRememberedAccount,
  rememberFirstLoggedInAccount,
  replaceRememberedAccount,
} from "@/lib/accountFallback";
import { supabase, supabaseIsConfigured } from "@/lib/supabaseClient";

// Identity for public pages (home, properties, property details).
//
// Returns { status, user, account, hasSession, isFallback, error } where
// status is "checking" | "authenticated" | "guest".
//
// A live Supabase session is authoritative. When it is missing or the
// account lookup fails, the first account that logged in on this browser
// is used as a fallback so going back to these pages does not turn the
// person into a visitor or ask them to log in again. `hasSession` tells
// callers whether actions that need real authentication may run; a
// fallback identity is for display and navigation only. An explicit
// sign-out clears the fallback.
export default function useAccountIdentity(enabled = true) {
  const [identity, setIdentity] = useState({
    status: "checking",
    user: null,
    account: null,
    hasSession: false,
    isFallback: false,
    error: "",
  });
  const loadSequence = useRef(0);

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;

    async function loadFromSession(session) {
      const sequence = ++loadSequence.current;
      const remembered = readRememberedAccount();

      if (!session?.user) {
        if (!active || sequence !== loadSequence.current) return;
        if (remembered) {
          setIdentity({
            status: "authenticated",
            user: { id: remembered.userId },
            account: accountFromRemembered(remembered),
            hasSession: false,
            isFallback: true,
            error: "",
          });
        } else {
          setIdentity({ status: "guest", user: null, account: null, hasSession: false, isFallback: false, error: "" });
        }
        return;
      }

      const user = session.user;
      try {
        const account = await fetchMyAccount(user.id);
        if (!active || sequence !== loadSequence.current) return;
        // A live session for a different person means they logged in as
        // someone else; that account becomes the one to fall back to.
        if (remembered && remembered.userId !== user.id) {
          replaceRememberedAccount(user.id, account);
        } else {
          rememberFirstLoggedInAccount(user.id, account);
        }
        setIdentity({
          status: "authenticated",
          user,
          account: { ...account, preferredRole: remembered?.userId === user.id ? remembered.preferredRole : null },
          hasSession: true,
          isFallback: false,
          error: "",
        });
      } catch (accountError) {
        if (!active || sequence !== loadSequence.current) return;
        const fallback = remembered?.userId === user.id ? accountFromRemembered(remembered) : null;
        setIdentity({
          status: "authenticated",
          user,
          account: fallback,
          hasSession: true,
          isFallback: Boolean(fallback),
          error: fallback ? "" : accountError.message || "Could not load your account details.",
        });
      }
    }

    if (!supabaseIsConfigured) {
      loadFromSession(null);
      return () => { active = false; };
    }

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (error) throw error;
        return loadFromSession(data.session);
      })
      .catch(() => loadFromSession(null));

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        clearRememberedAccount();
        loadSequence.current += 1;
        if (active) {
          setIdentity({ status: "guest", user: null, account: null, hasSession: false, isFallback: false, error: "" });
        }
        return;
      }
      if (session) {
        // Defer: calling Supabase queries synchronously inside the auth
        // callback can deadlock against its internal lock.
        setTimeout(() => loadFromSession(session), 0);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [enabled]);

  return identity;
}
