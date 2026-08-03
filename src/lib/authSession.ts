import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export type AuthProfile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: "user" | "shop_owner" | "admin";
  date_of_birth: string | null;
  avatar_url?: string | null;
  privacy_policy_accepted_at?: string | null;
  privacy_policy_version?: string | null;
  member_id: string | null;
  membership_tier: string | null;
  created_at: string;
};

export type AuthSnapshot = {
  session: Session | null;
  user: User | null;
  profile: AuthProfile | null;
};

let cachedSnapshot: AuthSnapshot | null = null;
let bootstrapPromise: Promise<AuthSnapshot> | null = null;
let profilePromise: Promise<AuthProfile | null> | null = null;

const profileSelect =
  "id, full_name, email, role, date_of_birth, avatar_url, privacy_policy_accepted_at, privacy_policy_version, member_id, membership_tier, created_at";

async function fetchProfile(userId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select(profileSelect)
    .eq("id", userId)
    .maybeSingle<AuthProfile>();

  if (error) {
    console.error("Profile fetch error:", error);
    return null;
  }

  return data ?? null;
}

export async function loadAuthSnapshot(force = false): Promise<AuthSnapshot> {
  if (!force && cachedSnapshot) return cachedSnapshot;
  if (!force && bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    if (error) {
      console.error("Auth session lookup failed:", error);
    }

    const user = session?.user ?? null;
    if (!user) {
      cachedSnapshot = { session: null, user: null, profile: null };
      profilePromise = null;
      return cachedSnapshot;
    }

    profilePromise = fetchProfile(user.id);
    const profile = await profilePromise;
    cachedSnapshot = { session, user, profile };
    return cachedSnapshot;
  })();

  try {
    return await bootstrapPromise;
  } finally {
    bootstrapPromise = null;
  }
}

export async function setAuthSession(session: Session | null): Promise<AuthSnapshot> {
  const user = session?.user ?? null;
  if (!user) {
    cachedSnapshot = { session: null, user: null, profile: null };
    profilePromise = null;
    return cachedSnapshot;
  }

  profilePromise = fetchProfile(user.id);
  const profile = await profilePromise;
  cachedSnapshot = { session, user, profile };
  return cachedSnapshot;
}

export async function getCachedUser() {
  return (await loadAuthSnapshot()).user;
}

export async function getCachedProfile() {
  const snapshot = await loadAuthSnapshot();
  if (snapshot.profile || !snapshot.user) return snapshot.profile;
  if (!profilePromise) profilePromise = fetchProfile(snapshot.user.id);
  const profile = await profilePromise;
  cachedSnapshot = { ...snapshot, profile };
  return profile;
}

export async function refreshCachedProfile() {
  const snapshot = await loadAuthSnapshot();
  if (!snapshot.user) return null;
  profilePromise = fetchProfile(snapshot.user.id);
  const profile = await profilePromise;
  cachedSnapshot = { ...snapshot, profile };
  return profile;
}

export function clearAuthSnapshot() {
  cachedSnapshot = null;
  bootstrapPromise = null;
  profilePromise = null;
}
