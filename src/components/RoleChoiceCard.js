import styles from "./OnboardingForm.module.css";

// One tick-box option such as "I am looking for a home".
export default function RoleChoiceCard({ title, description, checked, onChange, type = "checkbox", name }) {
  return (
    <label className={`${styles.choice} ${checked ? styles.choiceSelected : ""}`}>
      <input type={type} name={name} checked={checked} onChange={onChange} />
      <span>
        <span className={styles.choiceTitle}>{title}</span>
        <span className={styles.choiceText}>{description}</span>
      </span>
    </label>
  );
}
