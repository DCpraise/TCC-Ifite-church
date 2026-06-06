"use client";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, subDays, startOfDay, eachDayOfInterval } from "date-fns";
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import { TrendingUp, Users, CalendarCheck, Award } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useRouter } from "next/navigation";

type AnalyticsSession = { id: string; title: string; created_at: string; expires_at: string; attendance_records: { count: number }[] };

export default function AnalyticsPage() {
  const { isStaff, isAdmin, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && !isStaff && !isAdmin) router.push("/dashboard"); }, [loading, isStaff, isAdmin, router]);

  const { data: sessions = [] } = useQuery<AnalyticsSession[]>({
    queryKey: ["analytics-sessions"],
    queryFn: async () => {
      const { data } = await supabase.from("attendance_sessions").select("id, title, created_at, expires_at, attendance_records(count)").order("created_at", { ascending: true });
      return (data ?? []) as unknown as AnalyticsSession[];
    },
  });

  const { data: records = [] } = useQuery<{ scanned_at: string }[]>({
    queryKey: ["analytics-records"],
    queryFn: async () => {
      const since = subDays(new Date(), 30).toISOString();
      const { data } = await supabase.from("attendance_records").select("scanned_at").gte("scanned_at", since).order("scanned_at");
      return (data as { scanned_at: string }[] | null) ?? [];
    },
  });

  const { data: members = [] } = useQuery<{ created_at: string }[]>({
    queryKey: ["analytics-members"],
    queryFn: async () => {
      const { data } = await supabase.from("guest_members").select("created_at").order("created_at");
      return (data as { created_at: string }[] | null) ?? [];
    },
  });

  const days30 = eachDayOfInterval({ start: subDays(new Date(), 29), end: new Date() });
  const dailyData = days30.map(d => {
    const dayStart = startOfDay(d).getTime();
    const dayEnd = dayStart + 86400000;
    return {
      day: format(d, "MMM d"),
      count: records.filter(r => { const t = new Date(r.scanned_at).getTime(); return t >= dayStart && t < dayEnd; }).length,
      newMembers: members.filter(m => { const t = new Date(m.created_at).getTime(); return t >= dayStart && t < dayEnd; }).length,
    };
  });

  const sessionData = sessions.slice(-10).map(s => ({
    name: s.title.length > 14 ? s.title.slice(0, 14) + "…" : s.title,
    attended: s.attendance_records?.[0]?.count ?? 0,
  }));

  const totalAttendance = sessions.reduce((sum: number, s: AnalyticsSession) => sum + (s.attendance_records?.[0]?.count ?? 0), 0);
  const avgAttendance = sessions.length > 0 ? Math.round(totalAttendance / sessions.length) : 0;
  const bestSession = [...sessions].sort((a: AnalyticsSession, b: AnalyticsSession) => (b.attendance_records?.[0]?.count ?? 0) - (a.attendance_records?.[0]?.count ?? 0))[0];
  const bestCount = bestSession?.attendance_records?.[0]?.count ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div><h1 className="text-3xl font-bold">Analytics</h1><p className="mt-1 text-muted-foreground">Attendance trends and growth overview.</p></div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: CalendarCheck, label: "Total sessions", value: sessions.length },
          { icon: Users, label: "Total check-ins", value: totalAttendance },
          { icon: TrendingUp, label: "Avg per session", value: avgAttendance },
          { icon: Award, label: "Best turnout", value: bestCount, sub: bestSession?.title },
        ].map(s => (
          <div key={s.label} className="glass rounded-3xl p-6">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary"><s.icon className="h-5 w-5" /></div>
            <div className="mt-4 text-3xl font-bold">{s.value}</div>
            <div className="text-sm text-muted-foreground">{s.label}</div>
            {s.sub && <div className="mt-0.5 truncate text-xs text-primary/70">{s.sub}</div>}
          </div>
        ))}
      </div>

      <div className="glass rounded-3xl p-6">
        <h2 className="mb-1 font-display text-lg font-semibold">Daily check-ins · last 30 days</h2>
        <p className="mb-5 text-xs text-muted-foreground">How many people checked in each day</p>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={dailyData}>
            <defs>
              <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(270 60% 35%)" stopOpacity={0.3} />
                <stop offset="95%" stopColor="hsl(270 60% 35%)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(270 15% 88%)" />
            <XAxis dataKey="day" tick={{ fontSize: 11 }} interval={4} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={{ borderRadius: 12 }} />
            <Area type="monotone" dataKey="count" name="Check-ins" stroke="hsl(270 60% 35%)" fill="url(#ag)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="glass rounded-3xl p-6">
          <h2 className="mb-1 font-display text-lg font-semibold">New members · last 30 days</h2>
          <p className="mb-5 text-xs text-muted-foreground">First-time registrations per day</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={dailyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(270 15% 88%)" />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} interval={4} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip contentStyle={{ borderRadius: 12 }} />
              <Bar dataKey="newMembers" name="New members" fill="hsl(40 80% 55%)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="glass rounded-3xl p-6">
          <h2 className="mb-1 font-display text-lg font-semibold">Attendance per session</h2>
          <p className="mb-5 text-xs text-muted-foreground">Last 10 sessions</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={sessionData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(270 15% 88%)" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis dataKey="name" type="category" tick={{ fontSize: 11 }} width={90} />
              <Tooltip contentStyle={{ borderRadius: 12 }} />
              <Bar dataKey="attended" name="Attended" fill="hsl(270 60% 35%)" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="glass rounded-3xl">
        <div className="border-b border-border/60 px-6 py-4"><h2 className="font-display text-lg font-semibold">All sessions</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/40">
                {["Session","Date","Attended","Status"].map(h => <th key={h} className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {[...sessions].reverse().map((s: AnalyticsSession) => {
                const count = s.attendance_records?.[0]?.count ?? 0;
                const expired = new Date(s.expires_at) < new Date();
                return (
                  <tr key={s.id} className="border-b border-border/30 last:border-0 hover:bg-card/30">
                    <td className="px-5 py-3 font-medium">{s.title}</td>
                    <td className="px-5 py-3 text-muted-foreground">{format(new Date(s.created_at), "MMM d, yyyy")}</td>
                    <td className="px-5 py-3"><span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">{count} people</span></td>
                    <td className="px-5 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${expired ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}>{expired ? "Ended" : "Live"}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
