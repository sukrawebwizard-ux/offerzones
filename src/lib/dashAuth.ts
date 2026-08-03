// Mock client-side auth for dashboard prototype.
// NOTE: This is a frontend prototype only — replace with real server-side auth + RLS in production.
export type DashRole = "admin" | "shop";
const KEY = "oz-dash-session";

export type DashSession = { role: DashRole; name: string; email: string };

export const getSession = (): DashSession | null => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DashSession) : null;
  } catch {
    return null;
  }
};

export const signIn = (role: DashRole, email: string) => {
  const session: DashSession = {
    role,
    email,
    name: role === "admin" ? "Marco Borg" : "Valletta Bakehouse",
  };
  localStorage.setItem(KEY, JSON.stringify(session));
  return session;
};

export const signOut = () => localStorage.removeItem(KEY);
