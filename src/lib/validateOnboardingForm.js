// Checks the onboarding form before sending it. Returns an error message, or "" if all is fine.
// (The database checks again - this is only to give quick, friendly feedback.)

export function validateOnboardingForm({ fullName, wantsTenant, wantsAdvertiser, advertiserType, businessName }) {
  const name = (fullName || "").trim();
  if (name.length < 2) return "Please enter your full name.";
  if (name.length > 80) return "Your name is too long (80 characters at most).";
  if (!wantsTenant && !wantsAdvertiser) return "Choose how you will use RentCheck.";
  if (wantsAdvertiser && !["owner", "agent"].includes(advertiserType)) {
    return "Tell us if you are a property owner or an agent.";
  }
  if ((businessName || "").trim().length > 100) return "The business name is too long (100 characters at most).";
  return "";
}
