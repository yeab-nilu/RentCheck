"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import useRequireLogin from "@/hooks/useRequireLogin";
import { supabase } from "@/lib/supabaseClient";

export default function useRequireAdmin() {
  const router = useRouter();
  const { user, isCheckingLogin } = useRequireLogin();
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    if (!user) return;

    let active = true;
    supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", "admin")
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setLoadError(error);
        else if (!data) router.replace("/dashboard");
        else setIsAdmin(true);
      });

    return () => { active = false; };
  }, [user, router]);

  return {
    user,
    isChecking: isCheckingLogin || (!isAdmin && !loadError),
    isAdmin,
    loadError,
  };
}
