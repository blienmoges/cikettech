"use client";

import { createContext, useContext } from "react";
import { EMPTY_PERMISSIONS, can, canRead, canWrite, type Permissions } from "../../../lib/permissions";

type SessionValue = { role: string; email: string; permissions: Permissions };

const SessionContext = createContext<SessionValue>({ role: "", email: "", permissions: EMPTY_PERMISSIONS });

export function SessionProvider({ value, children }: { value: SessionValue; children: React.ReactNode }) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** Current user plus permission helpers for client components. */
export function useSession() {
  const session = useContext(SessionContext);
  return {
    ...session,
    isAdmin: session.role === "Administrator",
    canRead: (moduleName: string) => canRead(session.permissions, moduleName),
    canWrite: (moduleName: string) => canWrite(session.permissions, moduleName),
    can: (action: string) => can(session.permissions, action),
    canDelete: session.permissions.canDelete,
  };
}
