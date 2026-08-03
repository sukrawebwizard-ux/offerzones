import { supabase } from "@/lib/supabase";
import { PRIVACY_POLICY_VERSION } from "@/lib/privacyPolicy";
import { getCachedProfile, getCachedUser, refreshCachedProfile } from "@/lib/authSession";

export type ProfileRole = "user" | "shop_owner" | "admin";

export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: ProfileRole;
  date_of_birth: string | null;
  privacy_policy_accepted_at?: string | null;
  privacy_policy_version?: string | null;
  member_id: string | null;
  membership_tier: string | null;
  created_at: string;
};

async function storePrivacyPolicyAcceptance(userId: string) {
  const acceptedAt = new Date().toISOString();

  const { error } = await supabase
    .from("profiles")
    .update({
      privacy_policy_accepted_at: acceptedAt,
      privacy_policy_version: PRIVACY_POLICY_VERSION,
    })
    .eq("id", userId);

  return { acceptedAt, error };
}

export async function signUp(
  email: string,
  password: string,
  fullName: string,
  dateOfBirth: string,
  privacyPolicyAccepted = false,
) {
  const acceptedAt = privacyPolicyAccepted ? new Date().toISOString() : null;
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        date_of_birth: dateOfBirth || null,
        privacy_policy_accepted_at: acceptedAt,
        privacy_policy_version: privacyPolicyAccepted ? PRIVACY_POLICY_VERSION : null,
      },
    },
  });

  if (!error && privacyPolicyAccepted && data.user?.id) {
    const { error: acceptanceError } = await storePrivacyPolicyAcceptance(data.user.id);
    if (acceptanceError) {
      console.error("Unable to store privacy policy acceptance:", acceptanceError);
    }
  }

  return { data, error };
}

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  return { data, error };
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();

  return { error };
}

export async function updatePassword(password: string) {
  const { data, error } = await supabase.auth.updateUser({ password });

  return { data, error };
}

export async function requestPasswordReset(email: string) {
  const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });

  return { data, error };
}

export async function getProfile() {
  const cachedProfile = await getCachedProfile();
  if (cachedProfile) return cachedProfile as Profile;

  const user = await getCachedUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, date_of_birth, privacy_policy_accepted_at, privacy_policy_version, member_id, membership_tier, created_at")
    .eq("id", user.id)
    .single<Profile>();

  if (error) {
    console.error("Profile fetch error:", error);
    return null;
  }

  return data;
}

export async function updateProfile(values: Pick<Profile, "full_name" | "date_of_birth">) {
  const user = await getCachedUser();

  if (!user) return { data: null, error: new Error("Not signed in") };

  const { data, error } = await supabase
    .from("profiles")
    .update(values)
    .eq("id", user.id)
    .select("id, full_name, email, role, date_of_birth, privacy_policy_accepted_at, privacy_policy_version, member_id, membership_tier, created_at")
    .single<Profile>();

  if (!error) void refreshCachedProfile();

  return { data, error };
}

export function isAdmin(profile: Profile | null | undefined) {
  return profile?.role === "admin";
}

export function isShopOwner(profile: Profile | null | undefined) {
  return profile?.role === "shop_owner";
}
