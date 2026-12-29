"use client";

import { createContext, useContext } from "react";

// The workspace layout already authenticated the user and loaded their
// account. Pages inside the workspace read it from here instead of
// checking the session again — repeated session checks from several
// mounted components can interfere with token refresh and bounce a
// signed-in user to the login page.
export const AccountContext = createContext(null);

export function useWorkspaceAccount() {
  return useContext(AccountContext);
}
