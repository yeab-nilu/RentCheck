"use client";

import useRequireLogin from "@/hooks/useRequireLogin";

// Login is required before browsing anything: properties, property
// details, and the home page all sit behind this guard. A remembered
// account fallback is not enough — a real session is required, and
// anyone without one is sent to the login page first (and returned
// here after logging in).
export default function RequireLogin({ children }) {
  const { user, isCheckingLogin } = useRequireLogin();

  if (isCheckingLogin || !user) {
    return (
      <main style={{ padding: 40, textAlign: "center", color: "#46536a" }}>
        Please log in to continue...
      </main>
    );
  }
  return children;
}
