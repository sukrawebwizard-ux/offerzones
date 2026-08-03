import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import {
  AuthProfile,
  loadAuthSnapshot,
  refreshCachedProfile,
  setAuthSession,
} from "@/lib/authSession";

type AuthContextValue = {
  user: User | null;
  profile: AuthProfile | null;
  loading: boolean;
  refreshProfile: () => Promise<AuthProfile | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    void loadAuthSnapshot().then((snapshot) => {
      if (!active) return;
      setUser(snapshot.user);
      setProfile(snapshot.profile);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void setAuthSession(session).then((snapshot) => {
        if (!active) return;
        setUser(snapshot.user);
        setProfile(snapshot.profile);
        setLoading(false);
      });
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const refreshProfile = async () => {
    const nextProfile = await refreshCachedProfile();
    setProfile(nextProfile);
    return nextProfile;
  };

  const value = useMemo(
    () => ({ user, profile, loading, refreshProfile }),
    [loading, profile, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
};
