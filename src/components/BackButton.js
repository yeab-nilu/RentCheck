"use client";

import { useRouter } from "next/navigation";

// Goes back one step in the browser history (the page the person actually
// came from), instead of jumping to a fixed page like home. Only when
// there is no history to go back to (e.g. a shared link opened directly)
// does it fall back to `fallbackHref`.
export default function BackButton({ className, fallbackHref = "/properties", children }) {
  const router = useRouter();

  function goBack() {
    if (window.history.length > 1) router.back();
    else router.push(fallbackHref);
  }

  return (
    <button type="button" className={className} onClick={goBack}>
      {children}
    </button>
  );
}
