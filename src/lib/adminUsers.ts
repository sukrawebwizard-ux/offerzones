import { supabase } from "@/lib/supabase";

export type UserProfile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string;
  date_of_birth: string | null;
  created_at: string;
};

export type UserEvent = {
  id: string;
  user_id: string | null;
  event_type: string;
  created_at: string;
};

export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  age: number | null;
  joined: string;
  engagement: "High" | "Medium" | "Low";
  eventCount: number;
};

export type AgeGroupRow = {
  group: string;
  value: number;
};

export function calculateAge(date_of_birth: string | null) {
  if (!date_of_birth) return null;

  const dob = new Date(date_of_birth);
  if (Number.isNaN(dob.getTime())) return null;

  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDiff = now.getMonth() - dob.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dob.getDate())) {
    age -= 1;
  }

  return age >= 0 ? age : null;
}

function getEngagement(eventCount: number): AdminUserRow["engagement"] {
  if (eventCount >= 20) return "High";
  if (eventCount >= 8) return "Medium";
  return "Low";
}

function formatJoined(createdAt: string) {
  return new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(new Date(createdAt));
}

export function buildAgeGroups(users: UserProfile[]): AgeGroupRow[] {
  const groups: AgeGroupRow[] = [
    { group: "18-24", value: 0 },
    { group: "25-34", value: 0 },
    { group: "35-44", value: 0 },
    { group: "45-54", value: 0 },
    { group: "55+", value: 0 },
  ];

  users.forEach((user) => {
    const age = calculateAge(user.date_of_birth);
    if (age === null) return;

    if (age >= 18 && age <= 24) groups[0].value += 1;
    else if (age >= 25 && age <= 34) groups[1].value += 1;
    else if (age >= 35 && age <= 44) groups[2].value += 1;
    else if (age >= 45 && age <= 54) groups[3].value += 1;
    else if (age >= 55) groups[4].value += 1;
  });

  return groups;
}

export async function getAdminUsersData() {
  const { data: profiles, error: profilesError } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, date_of_birth, created_at")
    .eq("role", "user")
    .order("created_at", { ascending: false })
    .returns<UserProfile[]>();

  if (profilesError) return { data: null, error: profilesError };

  const userIds = (profiles ?? []).map((profile) => profile.id);
  let events: UserEvent[] = [];

  if (userIds.length > 0) {
    const { data: eventsData, error: eventsError } = await supabase
      .from("user_events")
      .select("id, user_id, event_type, created_at")
      .in("user_id", userIds)
      .returns<UserEvent[]>();

    if (eventsError) return { data: null, error: eventsError };

    events = eventsData ?? [];
  }

  const eventCountByUser = new Map<string, number>();
  events.forEach((event) => {
    if (!event.user_id) return;
    eventCountByUser.set(event.user_id, (eventCountByUser.get(event.user_id) ?? 0) + 1);
  });

  const rows: AdminUserRow[] = (profiles ?? []).map((profile) => {
    const eventCount = eventCountByUser.get(profile.id) ?? 0;

    return {
      id: profile.id,
      name: profile.full_name?.trim() || "Unnamed User",
      email: profile.email || "N/A",
      age: calculateAge(profile.date_of_birth),
      joined: formatJoined(profile.created_at),
      engagement: getEngagement(eventCount),
      eventCount,
    };
  });

  return {
    data: {
      users: profiles ?? [],
      rows,
      ageGroups: buildAgeGroups(profiles ?? []),
    },
    error: null,
  };
}
