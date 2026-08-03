import { supabase } from "@/lib/supabase";

export type AdminAnalyticsEvent = {
  id: string;
  user_id: string | null;
  event_type: string;
  entity_type: string | null;
  entity_id: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  metadata: any;
  created_at: string;
};

export type AdminAnalyticsProfile = {
  id: string;
  role: string;
  date_of_birth: string | null;
};

export type ClickTrendPoint = {
  day: string;
  clicks: number;
};

export type TopSearchPoint = {
  term: string;
  count: number;
};

export type AgeGroupPoint = {
  group: "18\u201324" | "25\u201334" | "35\u201344" | "45\u201354" | "55+";
  count: number;
};

export type AdminAnalyticsData = {
  clickTrends: ClickTrendPoint[];
  topSearches: TopSearchPoint[];
  ageGroupEngagement: AgeGroupPoint[];
};

type RequireAdminResult = {
  authorized: boolean;
  signedIn: boolean;
  profile: { id: string; role: string | null } | null;
};

export class AdminAnalyticsAccessError extends Error {
  redirectTo: "/403";

  constructor(message: string, redirectTo: "/403") {
    super(message);
    this.name = "AdminAnalyticsAccessError";
    this.redirectTo = redirectTo;
  }
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const AGE_GROUPS: AgeGroupPoint["group"][] = ["18\u201324", "25\u201334", "35\u201344", "45\u201354", "55+"];
const ANALYTICS_EVENT_TYPES = ["offer_view", "offer_click", "offer_save", "shop_view", "shop_follow", "search"];
const ENGAGEMENT_EVENT_TYPES = new Set(ANALYTICS_EVENT_TYPES);

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function toMondayFirstIndex(day: number) {
  return (day + 6) % 7;
}

function emptyClickTrends(): ClickTrendPoint[] {
  return WEEKDAYS.map((day) => ({ day, clicks: 0 }));
}

function emptyAgeGroups(): AgeGroupPoint[] {
  return AGE_GROUPS.map((group) => ({ group, count: 0 }));
}

export async function requireAdmin(): Promise<RequireAdminResult> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) return { authorized: false, signedIn: false, profile: null };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle<{ id: string; role: string | null }>();

  if (profileError) throw profileError;

  return {
    authorized: profile?.role === "admin",
    signedIn: true,
    profile: profile ?? null,
  };
}

async function fetchPagedAnalyticsEvents(startIso: string) {
  const pageSize = 1000;
  const events: AdminAnalyticsEvent[] = [];
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await supabase
      .from("user_events")
      .select("id,user_id,event_type,entity_type,entity_id,metadata,created_at")
      .gte("created_at", startIso)
      .in("event_type", ANALYTICS_EVENT_TYPES)
      .order("created_at", { ascending: false })
      .range(from, to)
      .returns<AdminAnalyticsEvent[]>();
    // RLS note:
    // Admins need select on user_events using:
    // exists (select 1 from profiles where profiles.id = auth.uid() and profiles.role = 'admin')

    if (error) throw error;

    const rows = data ?? [];
    events.push(...rows);

    if (rows.length < pageSize) break;
    from += pageSize;
  }

  return events;
}

async function fetchProfilesForUserIds(userIds: string[]) {
  const profiles: AdminAnalyticsProfile[] = [];
  const chunkSize = 500;

  for (let index = 0; index < userIds.length; index += chunkSize) {
    const chunk = userIds.slice(index, index + chunkSize);
    const { data, error } = await supabase
      .from("profiles")
      .select("id, role, date_of_birth")
      .in("id", chunk)
      .returns<AdminAnalyticsProfile[]>();
    // RLS note:
    // Admins need select on profiles.role and profiles.date_of_birth using the admin profile exists policy pattern.

    if (error) throw error;
    profiles.push(...(data ?? []));
  }

  return profiles;
}

export async function fetchAdminAnalyticsEvents() {
  const admin = await requireAdmin();

  if (!admin.signedIn) {
    throw new AdminAnalyticsAccessError("Admin analytics access is not allowed.", "/403");
  }

  if (!admin.authorized) {
    throw new AdminAnalyticsAccessError("Admin analytics access is not allowed.", "/403");
  }

  const thirtyDaysAgo = addDays(new Date(), -30).toISOString();
  const events = await fetchPagedAnalyticsEvents(thirtyDaysAgo);
  const profiles = await fetchProfilesForUserIds(getUniqueUserIds(events));

  return { events, profiles };
}

export async function fetchAdminAnalyticsData(): Promise<AdminAnalyticsData> {
  const { events, profiles } = await fetchAdminAnalyticsEvents();

  return {
    clickTrends: calculateClickTrends(events),
    topSearches: calculateTopSearches(events),
    ageGroupEngagement: calculateAgeGroupEngagement(events, profiles),
  };
}

export function calculateClickTrends(events: AdminAnalyticsEvent[]): ClickTrendPoint[] {
  const buckets = emptyClickTrends();
  const sevenDaysAgo = addDays(new Date(), -7).getTime();

  events.forEach((event) => {
    if (event.event_type !== "offer_click") return;

    const created = new Date(event.created_at);
    const createdTime = created.getTime();
    if (Number.isNaN(createdTime) || createdTime < sevenDaysAgo) return;

    const bucket = buckets[toMondayFirstIndex(created.getDay())];
    if (bucket) bucket.clicks += 1;
  });

  return buckets;
}

export function calculateTopSearches(events: AdminAnalyticsEvent[]): TopSearchPoint[] {
  const counts = new Map<string, number>();

  events.forEach((event) => {
    if (event.event_type !== "search") return;

    const rawTerm = event.metadata?.search_term ?? event.metadata?.query;
    const term = normalizeSearchTerm(rawTerm);
    if (!term) return;

    counts.set(term, (counts.get(term) ?? 0) + 1);
  });

  return Array.from(counts.entries())
    .map(([term, count]) => ({ term, count }))
    .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term))
    .slice(0, 5);
}

export function calculateAgeGroupEngagement(
  events: AdminAnalyticsEvent[],
  profiles: AdminAnalyticsProfile[],
): AgeGroupPoint[] {
  const counts = new Map<AgeGroupPoint["group"], number>(AGE_GROUPS.map((group) => [group, 0]));
  const profileMap = new Map(
    profiles
      .filter((profile) => profile.role === "user" && profile.date_of_birth)
      .map((profile) => [profile.id, profile]),
  );

  const engagedUserIds = getUniqueUserIds(events.filter((event) => ENGAGEMENT_EVENT_TYPES.has(event.event_type)));

  engagedUserIds.forEach((userId) => {
    const profile = profileMap.get(userId);
    if (!profile) return;

    const age = calculateAge(profile.date_of_birth);
    if (age === null) return;

    const group = getAgeGroup(age);
    if (!group) return;

    counts.set(group, (counts.get(group) ?? 0) + 1);
  });

  return AGE_GROUPS.map((group) => ({ group, count: counts.get(group) ?? 0 }));
}

export function calculateAge(dateOfBirth: string | null) {
  if (!dateOfBirth) return null;

  const birth = new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime())) return null;

  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const monthDiff = now.getMonth() - birth.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
    age -= 1;
  }

  return age >= 0 ? age : null;
}

export function getUniqueUserIds(events: AdminAnalyticsEvent[]) {
  return Array.from(
    new Set(
      events
        .map((event) => event.user_id)
        .filter((id): id is string => typeof id === "string" && id.trim().length > 0),
    ),
  );
}

export function normalizeSearchTerm(term: unknown) {
  if (typeof term !== "string") return "";
  return term.trim().toLowerCase().replace(/\s+/g, " ");
}

function getAgeGroup(age: number): AgeGroupPoint["group"] | null {
  if (age >= 18 && age <= 24) return "18\u201324";
  if (age >= 25 && age <= 34) return "25\u201334";
  if (age >= 35 && age <= 44) return "35\u201344";
  if (age >= 45 && age <= 54) return "45\u201354";
  if (age >= 55) return "55+";
  return null;
}
