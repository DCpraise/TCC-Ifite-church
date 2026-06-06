"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import { format, subDays, startOfDay } from "date-fns";
import { CalendarCheck, TrendingUp, Users, QrCode, BarChart3, ScanLine } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export default function DashboardPage() {
  const { isStaff, isAdmin } = useAuth();

  const { data: totalSessions = 0 } = useQuery({
    queryKey: ["total-sessions"],
    queryFn: async () => {
      const { count } = await supabase.from("attendance_sessions").select("*", { count: "exact", head: true });
      return count ?? 0;
    },
  });

  const { data: totalMembers = 0 } = useQuery({
    queryKey: ["total-members"],
    queryFn: async () => {
      const { count } = await supabase.from("guest_members").select("*", { count: "exact", head: true });
      return count ?? 0;
    },
  });

  const { data: totalCheckIns = 0 } = useQuery({
    queryKey: ["total-checkins"],
    queryFn: async () => {
      const { count } = await supabase.from("attendance_records").select("*", { count: "exact", head: true });
      return count ?? 0;
    },
  });

  const { data: recentSessions = [] } = useQuery<any[]>({
    queryKey: ["recent-sessions-dashboard"],
    enabled: isStaff || isAdmin,
    queryFn: async () => {
      const { data } = await supabase.from("attendance_sessions")
        .select("id, title, created_at, expires_at, attendance_records(count)")
        .order("created_at", { ascending: false }).limit(5);
      return (data ?? []) as any[];
    },
  });

  const { data: recentRecords = [] } = useQuery<any[]>({
    queryKey: ["recent-records-chart"],
    queryFn: async () => {
      const since = subDays(new Date(), 6).toISOString();
      const { data } = await supabase.from("attendance_records").select("scanned_at").gte("scanned_at", since);
      return data ?? [];
    },
  });

  const days = Array.from({ length: 7 }).map((_, i) => startOfDay(subDays(new Date(), 6 - i)));
  const chartData = days.map(d => ({
    day: format(d, "EEE"),
    count: recentRecords.filter(r => startOfDay(new Date(r.scanned_at)).getTime() === d.getTime()).length,
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="mt-1 text-muted-foreground">Welcome back — here&apos;s your overview.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          { icon: CalendarCheck, label: "Total sessions", value: totalSessions },
          { icon: Users, label: "Registered members", value: totalMembers },
          { icon: TrendingUp, label: "Total check-ins", value: totalCheckIns },
        ].map(s => (
          <div key={s.label} className="glass rounded-3xl p-6">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary">
              <s.icon className="h-5 w-5" />
            </div>
            <div className="mt-4 text-3xl font-bold">{s.value}</div>
            <div className="text-sm text-muted-foreground">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="glass rounded-3xl p-6 lg:col-span-2">
          <h2 className="mb-4 font-display text-lg font-semibold">Check-ins · last 7 days</h2>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(270 15% 88%)" />
              <XAxis dataKey="day" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip contentStyle={{ borderRadius: 12 }} />
              <Bar dataKey="count" name="Check-ins" fill="hsl(270 60% 35%)" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="glass rounded-3xl p-6">
          <h2 className="font-display text-lg font-semibold">Quick actions</h2>
          <div className="mt-4 space-y-3">
            {(isStaff || isAdmin) && (
              <Link href="/admin" className="flex items-center gap-3 rounded-2xl bg-primary p-4 text-primary-foreground shadow-lg shadow-primary/30">
                <QrCode className="h-5 w-5" />
                <div><div className="font-semibold">Create session</div><div className="text-xs opacity-80">Generate a new QR code</div></div>
              </Link>
            )}
            {(isStaff || isAdmin) && (
              <Link href="/members" className="flex items-center gap-3 rounded-2xl border border-border bg-card/60 p-4">
                <Users className="h-5 w-5 text-primary" />
                <div><div className="font-semibold">View members</div><div className="text-xs text-muted-foreground">See who attended</div></div>
              </Link>
            )}
            {(isStaff || isAdmin) && (
              <Link href="/analytics" className="flex items-center gap-3 rounded-2xl border border-border bg-card/60 p-4">
                <BarChart3 className="h-5 w-5 text-primary" />
                <div><div className="font-semibold">Analytics</div><div className="text-xs text-muted-foreground">Trends and growth</div></div>
              </Link>
            )}
            {!isStaff && !isAdmin && (
              <Link href="/scan" className="flex items-center gap-3 rounded-2xl bg-primary p-4 text-primary-foreground shadow-lg shadow-primary/30">
                <ScanLine className="h-5 w-5" />
                <div><div className="font-semibold">Scan QR</div><div className="text-xs opacity-80">Mark your attendance</div></div>
              </Link>
            )}
          </div>
        </div>
      </div>

      {(isStaff || isAdmin) && (
        <div className="glass rounded-3xl p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">Recent sessions</h2>
            <Link href="/admin" className="text-xs text-primary hover:underline">View all</Link>
          </div>
          {recentSessions.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No sessions yet. <Link href="/admin" className="text-primary hover:underline">Create one</Link></p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-muted-foreground">
                  <tr><th className="pb-3">Session</th><th className="pb-3">Date</th><th className="pb-3">Attended</th><th className="pb-3">Status</th></tr>
                </thead>
                <tbody>
                  {recentSessions.map((s: any) => {
                    const expired = new Date(s.expires_at) < new Date();
                    return (
                      <tr key={s.id} className="border-t border-border/60">
                        <td className="py-3 font-medium">{s.title}</td>
                        <td className="py-3 text-muted-foreground">{format(new Date(s.created_at), "MMM d, yyyy")}</td>
                        <td className="py-3"><span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">{s.attendance_records?.[0]?.count ?? 0}</span></td>
                        <td className="py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${expired ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}>{expired ? "Ended" : "Live"}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
