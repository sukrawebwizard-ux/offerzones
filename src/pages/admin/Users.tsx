import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AdminLayout } from "@/components/dashboard/AdminLayout";
import { Surface, SectionTitle } from "@/components/dashboard/StatCard";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { getAdminUsersData, AdminUserRow, AgeGroupRow } from "@/lib/adminUsers";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const eng: Record<string, string> = {
  High: "bg-primary-soft text-primary",
  Medium: "bg-[hsl(var(--accent-gold)/0.18)] text-[hsl(var(--accent-gold))]",
  Low: "bg-muted text-muted-foreground",
};

const AdminUsers = () => {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [ageGroups, setAgeGroups] = useState<AgeGroupRow[]>([
    { group: "18-24", value: 0 },
    { group: "25-34", value: 0 },
    { group: "35-44", value: 0 },
    { group: "45-54", value: 0 },
    { group: "55+", value: 0 },
  ]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadUsers() {
      setLoading(true);
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (!active) return;

      if (authError || !user) {
        navigate("/403", { replace: true });
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single<{ role: string }>();

      if (!active) return;

      if (profileError || profile?.role !== "admin") {
        navigate("/403", { replace: true });
        return;
      }

      const { data, error: usersError } = await getAdminUsersData();

      if (!active) return;

      if (usersError) {
        console.error("Unable to load users:", usersError);
        setError("Unable to load users.");
        setRows([]);
      } else {
        setRows(data?.rows ?? []);
        setAgeGroups(data?.ageGroups ?? []);
      }

      setLoading(false);
    }

    loadUsers();

    return () => {
      active = false;
    };
  }, [navigate]);

  const filteredRows = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return rows;

    return rows.filter((row) =>
      row.name.toLowerCase().includes(term) || row.email.toLowerCase().includes(term),
    );
  }, [q, rows]);

  return (
    <AdminLayout title="Users" searchValue={q} onSearchChange={setQ}>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Surface className="lg:col-span-2">
          <SectionTitle title="All users" />
          <div className="overflow-x-auto">
            <table className="w-full text-[14px]">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="text-left font-medium py-3 px-2">Name</th>
                  <th className="text-left font-medium py-3 px-2">Email</th>
                  <th className="text-right font-medium py-3 px-2">Age</th>
                  <th className="text-right font-medium py-3 px-2">Joined</th>
                  <th className="text-right font-medium py-3 px-2">Engagement</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-muted-foreground">Loading users...</td>
                  </tr>
                )}

                {!loading && error && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-destructive">{error}</td>
                  </tr>
                )}

                {!loading && !error && rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-muted-foreground">No users found</td>
                  </tr>
                )}

                {!loading && !error && rows.length > 0 && filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-muted-foreground">No matching users found</td>
                  </tr>
                )}

                {!loading && !error && filteredRows.map((u) => (
                  <tr key={u.id} className="border-t border-border hover:bg-muted/40 transition-smooth">
                    <td className="py-3 px-2 font-medium">{u.name}</td>
                    <td className="py-3 px-2 text-muted-foreground">{u.email}</td>
                    <td className="py-3 px-2 text-right tabular-nums">{u.age ?? "N/A"}</td>
                    <td className="py-3 px-2 text-right text-muted-foreground">{u.joined}</td>
                    <td className="py-3 px-2 text-right">
                      <span className={cn("px-2.5 py-1 rounded-full text-[11px] font-medium", eng[u.engagement])}>{u.engagement}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Surface>
        <Surface>
          <SectionTitle title="Age groups" />
          <div className="h-[260px]">
            <ResponsiveContainer>
              <BarChart data={ageGroups} layout="vertical" margin={{ left: 12 }}>
                <CartesianGrid stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                <YAxis dataKey="group" type="category" stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12, fontSize: 12 }} />
                <Bar dataKey="value" fill="hsl(var(--primary))" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Surface>
      </div>
    </AdminLayout>
  );
};

export default AdminUsers;
