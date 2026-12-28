"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { loginUrlFor } from "@/lib/loginRedirect";
import { waitForSession } from "@/lib/sessionCheck";

// Use on any page that needs a logged-in user.
// Returns { user, isCheckingLogin }. If nobody is logged in, goes to
// /login and returns here after login.
export default function useRequireLogin() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [isCheckingLogin, setIsCheckingLogin] = useState(true);

  useEffect(() => {
    let active = true;

    // Wait for the session to be restored before deciding the person
    // is logged out; a single empty answer right after login is not
    // proof of logout.
    waitForSession(() => supabase.auth.getSession()).then((session) => {
      if (!active) return;
      if (!session) router.replace(loginUrlFor(window.location.pathname));
      else {
        setUser(session.user);
        setIsCheckingLogin(false);
      }
    });

    // Only an explicit sign-out sends the person to login. Auth events
    // can also fire with a null session while the stored session is
    // still being restored (INITIAL_SESSION); treating those as a
    // logout bounced logged-in people to the login page when they
    // pressed "Browse properties".
    let sawSession = false;
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session) {
        sawSession = true;
        setUser(session.user);
        setIsCheckingLogin(false);
      } else if (event === "SIGNED_OUT" && sawSession) {
        router.replace(loginUrlFor(window.location.pathname));
      }
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [router]);

  return { user, isCheckingLogin };
}
