"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import useRequireLogin from "./useRequireLogin";
import { fetchMyAccount } from "@/lib/accountService";

// Use on pages only for advertisers.
// Logged-out visitors go to /login, people without the advertiser role go to /dashboard.
export default function useRequireAdvertiser() {
  const router = useRouter();
  const { user, isCheckingLogin } = useRequireLogin();
  const [isAdvertiser, setIsAdvertiser] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [account, setAccount] = useState(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchMyAccount(user.id)
      .then((account) => {
        if (!active) return;
        if (!account.roles.includes("advertiser")) router.replace("/dashboard");
        else {
          setAccount(account);
          setIsAdvertiser(true);
        }
      })
      .catch((error) => {
        if (active) setLoadError(error);
      });
    return () => { active = false; };
  }, [user, router]);

  return { user, account, isChecking: isCheckingLogin || (!isAdvertiser && !loadError), loadError };
}
