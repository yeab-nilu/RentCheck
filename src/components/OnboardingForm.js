"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import useRequireLogin from "@/hooks/useRequireLogin";
import { fetchMyAccount, submitOnboarding } from "@/lib/accountService";
import { validateOnboardingForm } from "@/lib/validateOnboardingForm";
import { ADVERTISER_TYPES } from "@/lib/advertiserTypes";
import RoleChoiceCard from "./RoleChoiceCard";
import styles from "./OnboardingForm.module.css";

// Shown once after a person's first login: name + how they will use RentCheck.
export default function OnboardingForm() {
  const router = useRouter();
  const { user, isCheckingLogin } = useRequireLogin();

  const [fullName, setFullName] = useState("");
  const [wantsTenant, setWantsTenant] = useState(false);
  const [wantsAdvertiser, setWantsAdvertiser] = useState(false);
  const [advertiserType, setAdvertiserType] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // If this person already finished onboarding, do not show the form again.
  useEffect(() => {
    if (!user) return;
    fetchMyAccount(user.id)
      .then((account) => { if (account.isOnboarded) router.replace("/dashboard"); })
      .catch(() => {});
  }, [user, router]);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = { fullName, wantsTenant, wantsAdvertiser, advertiserType, businessName };
    const problem = validateOnboardingForm(form);
    if (problem) { setErrorMessage(problem); return; }

    setErrorMessage("");
    setIsSaving(true);
    try {
      await submitOnboarding(form);
      router.replace("/dashboard");
    } catch {
      setErrorMessage("We could not save your details. Please try again.");
      setIsSaving(false);
    }
  }

  if (isCheckingLogin) return <p style={{ padding: 24 }}>Loading...</p>;

  return (
    <main className={styles.wrap}>
      <form className={styles.card} onSubmit={handleSubmit}>
        <h1 className={styles.title}>Welcome to RentCheck</h1>
        <p className={styles.hint}>Tell us a little about you. This takes a minute.</p>

        <label className={styles.label} htmlFor="fullName">Full name</label>
        <input id="fullName" className={styles.input} value={fullName}
               onChange={(e) => setFullName(e.target.value)} autoComplete="name" />

        <label className={styles.label}>How will you use RentCheck?</label>
        <RoleChoiceCard
          title="I am looking for a home"
          description="Search, compare and verify rental properties"
          checked={wantsTenant}
          onChange={(e) => setWantsTenant(e.target.checked)}
        />
        <RoleChoiceCard
          title="I advertise properties"
          description="List homes for rent and get verified"
          checked={wantsAdvertiser}
          onChange={(e) => setWantsAdvertiser(e.target.checked)}
        />

        {wantsAdvertiser && (
          <div className={styles.advertiserBox}>
            {ADVERTISER_TYPES.map((option) => (
              <RoleChoiceCard
                key={option.value}
                type="radio"
                name="advertiserType"
                title={option.label}
                description={option.description}
                checked={advertiserType === option.value}
                onChange={() => setAdvertiserType(option.value)}
              />
            ))}
            <label className={styles.label} htmlFor="businessName">Business name (optional)</label>
            <input id="businessName" className={styles.input} value={businessName}
                   onChange={(e) => setBusinessName(e.target.value)} />
          </div>
        )}

        <button className={styles.button} disabled={isSaving}>
          {isSaving ? "Saving..." : "Continue"}
        </button>
        {errorMessage && <p className={styles.error} role="alert">{errorMessage}</p>}
      </form>
    </main>
  );
}
