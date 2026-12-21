import styles from "./LoginForms.module.css";

// Step 2 of login: the user types the 6-digit code they received by SMS.
export default function OtpCodeForm({
  phone, code, onCodeChange, onSubmit, onResend, onChangeNumber, secondsUntilResend, isLoading,
}) {
  return (
    <form onSubmit={onSubmit}>
      <h1 className={styles.title}>Enter the code</h1>
      <p className={styles.hint}>Sent to {phone}</p>
      <input
        className={styles.otp}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(e) => onCodeChange(e.target.value.replace(/\D/g, ""))}
        aria-label="6-digit code"
      />
      <button className={styles.button} disabled={isLoading}>
        {isLoading ? "Checking..." : "Log in"}
      </button>
      <button
        type="button"
        className={styles.link}
        disabled={secondsUntilResend > 0 || isLoading}
        onClick={onResend}
      >
        {secondsUntilResend > 0 ? `Send a new code in ${secondsUntilResend}s` : "Send a new code"}
      </button>
      <br />
      <button type="button" className={styles.link} onClick={onChangeNumber}>
        Change phone number
      </button>
    </form>
  );
}
