import styles from "./LoginForms.module.css";

// Step 1 of login: the user types their phone number.
export default function PhoneNumberForm({ phoneInput, onPhoneInputChange, onSubmit, isLoading }) {
  return (
    <form onSubmit={onSubmit}>
      <h1 className={styles.title}>Log in or register</h1>
      <p className={styles.hint}>We will send a 6-digit code to your phone.</p>
      <label className={styles.label} htmlFor="phone">Phone number</label>
      <div className={styles.phoneRow}>
        <span className={styles.prefix}>+251</span>
        <input
          id="phone"
          className={styles.input}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="911 234 567"
          value={phoneInput}
          onChange={(e) => onPhoneInputChange(e.target.value)}
        />
      </div>
      <button className={styles.button} disabled={isLoading}>
        {isLoading ? "Sending..." : "Send code"}
      </button>
    </form>
  );
}
