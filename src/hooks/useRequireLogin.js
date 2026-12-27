"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { loginUrlFor } from "@/lib/loginRedirect";

// Use on any page that needs a logged-in user.
// Returns { user, isCheckingLogin }. If nobody is logged in, goes to /login.
export default function useRequireLogin() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [isCheckingLogin, setIsCheckingLogin] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) router.replace(loginUrlFor(window.location.pathname));
      else {
        setUser(data.session.user);
        setIsCheckingLogin(false);
      }
    });

    // If the user logs out in another tab, send them to login too.
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace(loginUrlFor(window.location.pathname));
    });
    return () => listener.subscription.unsubscribe();
  }, [router]);

  return { user, isCheckingLogin };
}
