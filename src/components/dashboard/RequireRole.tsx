import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { ProfileRole } from "@/lib/auth";

type AccessState = {
  allowed: boolean;
  reason: "checking" | "guest" | "no_user" | "wrong_role" | null;
};

type RequireRoleProps = {
  role: ProfileRole;
  children: JSX.Element;
  allowGuest?: boolean;
  guestRedirectTo?: string;
};

export const RequireRole = ({ role, children, allowGuest = false, guestRedirectTo }: RequireRoleProps) => {
  const [access, setAccess] = useState<AccessState>({ allowed: false, reason: "checking" });
  const loc = useLocation();
  const { user, profile, loading } = useAuth();

  useEffect(() => {
    if (loading) {
      setAccess({ allowed: false, reason: "checking" });
      return;
    }

    if (!user) {
      setAccess({ allowed: allowGuest, reason: allowGuest ? "guest" : "no_user" });
      return;
    }

    setAccess(profile?.role === role ? { allowed: true, reason: null } : { allowed: false, reason: "wrong_role" });
  }, [allowGuest, loading, profile?.role, role, user]);

  if (access.reason === "checking") {
    return (
      <div className="min-h-screen grid place-items-center bg-background text-muted-foreground">
        Loading access...
      </div>
    );
  }

  if (!access.allowed) {
    if (access.reason === "no_user" && guestRedirectTo) {
      return <Navigate to={guestRedirectTo} replace />;
    }

    if (access.reason === "no_user" && role === "user") {
      const redirect = `${loc.pathname}${loc.search}${loc.hash}`;
      return <Navigate to={`/signup?redirect=${encodeURIComponent(redirect)}`} replace />;
    }

    return <Navigate to="/403" replace />;
  }

  return children;
};
