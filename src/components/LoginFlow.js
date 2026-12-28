"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase, supabaseIsConfigured } from "@/lib/supabaseClient";
import { normalizeEthiopianPhone } from "@/lib/ethiopianPhone";
import { clearRememberedAccount } from "@/lib/accountFallback";
import PhoneNumberForm from "./PhoneNumberForm";
import OtpCodeForm from "./OtpCodeForm";
import styles from "./LoginForms.module.css";

const RESEND_WAIT_SECONDS = 60;

// Holds the state of the whole login: which step we are on, what was typed, errors.
export default function LoginFlow() {
  const router = useRouter();
  const [step, setStep] = useState("phone"); // "phone" or "code"
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState(""); // standard form, e.g. +251911234567
  const [code, setCode] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [secondsUntilResend, setSecondsUntilResend] = useState(0);
  // Start by checking for an existing session so coming back to /login
  // falls back to the account that is already logged in instead of
  // asking for a phone number again.
  const [isCheckingSession, setIsCheckingSession] = useState(supabaseIsConfigured);
  const [existingSession, setExistingSession] = useState(null);

  useEffect(() => {
    if (!supabaseIsConfigured) return;
    let active = true;
    supabase.auth.getSession()
      .then(({ data }) => {
        if (!active) return;
        // Do not jump straight into a dashboard: the first page is the
        // login page, so show who is signed in and let the person
        // choose to continue or sign in with a different account.
        if (data.session) setExistingSession(data.session);
        setIsCheckingSession(false);
      })
      .catch(() => {
        if (active) setIsCheckingSession(false);
      });
    return () => { active = false; };
  }, []);

  async function handleUseDifferentAccount() {
    setIsLoading(true);
    await supabase.auth.signOut();
    clearRememberedAccount();
    setExistingSession(null);
    setIsLoading(false);
  }

  useEffect(() => {
    if (secondsUntilResend <= 0) return;
    const timer = setTimeout(() => setSecondsUntilResend(secondsUntilResend - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsUntilResend]);

  async function sendCode(number) {
    setErrorMessage("");
    setIsLoading(true);
    const { error } = await supabase.auth.signInWithOtp({ phone: number });
    setIsLoading(false);
    if (error) {
      setErrorMessage(describeSendError(error));
      return false;
    }
    setSecondsUntilResend(RESEND_WAIT_SECONDS);
    return true;
  }

  async function handlePhoneSubmit(event) {
    event.preventDefault();
    const normalized = normalizeEthiopianPhone(phoneInput);
    if (!normalized) {
      setErrorMessage("Enter a valid Ethiopian mobile number, for example 0911 234 567.");
      return;
    }
    setPhone(normalized);
    if (await sendCode(normalized)) setStep("code");
  }

  async function handleCodeSubmit(event) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setErrorMessage("The code has 6 digits.");
      return;
    }
    setErrorMessage("");
    setIsLoading(true);
    const { error } = await supabase.auth.verifyOtp({ phone, token: code, type: "sms" });
    setIsLoading(false);
    if (error) {
      setErrorMessage("That code is wrong or has expired. Please try again.");
      return;
    }
    // A fresh login replaces any earlier remembered account; the
    // dashboard records this account as the new fallback.
    clearRememberedAccount();
    router.push("/dashboard"); // the dashboard sends new users on to onboarding
  }

  function handleChangeNumber() {
    setStep("phone");
    setCode("");
    setErrorMessage("");
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/home" className={styles.brand}>Rent<span>Check</span></Link>
        <Link href="/properties" className={styles.browseLink}>Browse properties</Link>
      </header>

      <div className={styles.layout}>
        <section className={styles.intro} aria-hidden="true">
          <p className={styles.eyebrow}>RENT WITH MORE CONFIDENCE</p>
          <h2>Find, compare and verify rental homes in Ethiopia.</h2>
          <p>Explore rental information, compare asking prices and learn what to check before making a decision.</p>
          <span className={styles.introMark}>R<span>C</span></span>
        </section>

        <div className={styles.card}>
          {isCheckingSession ? (
            <p className={styles.checking} role="status">Checking your account...</p>
          ) : existingSession ? (
            <div>
              <h2 className={styles.existingTitle}>You are already signed in</h2>
              <p className={styles.existingText}>
                Signed in as <strong>{existingSession.user.phone || "your RentCheck account"}</strong>.
                Continue to your dashboard, or sign in with a different account.
              </p>
              <button
                type="button"
                className={styles.continueButton}
                onClick={() => router.push("/dashboard")}
              >
                Continue to my dashboard
              </button>
              <button
                type="button"
                className={styles.differentButton}
                onClick={handleUseDifferentAccount}
                disabled={isLoading}
              >
                {isLoading ? "Signing out..." : "Sign in with a different account"}
              </button>
            </div>
          ) : (
            <>
              {!supabaseIsConfigured && (
                <div className={styles.warn}>
                  Supabase is not connected yet. Copy <code>.env.local.example</code> to{" "}
                  <code>.env.local</code> and fill in your project values.
                </div>
              )}

              {step === "phone" ? (
                <PhoneNumberForm
                  phoneInput={phoneInput}
                  onPhoneInputChange={setPhoneInput}
                  onSubmit={handlePhoneSubmit}
                  isLoading={isLoading}
                />
              ) : (
                <OtpCodeForm
                  phone={phone}
                  code={code}
                  onCodeChange={setCode}
                  onSubmit={handleCodeSubmit}
                  onResend={() => sendCode(phone)}
                  onChangeNumber={handleChangeNumber}
                  secondsUntilResend={secondsUntilResend}
                  isLoading={isLoading}
                />
              )}

              {errorMessage && <p className={styles.error} role="alert">{errorMessage}</p>}
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function describeSendError(error) {
  const message = (error.message || "").toLowerCase();
  if (message.includes("rate") || message.includes("seconds")) return "Please wait a minute before asking for another code.";
  if (message.includes("provider") || message.includes("sms")) return "We could not send the SMS right now. Please try again later.";
  return "Something went wrong. Please try again.";
}
