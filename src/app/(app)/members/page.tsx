"use client";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { Users, Phone, Search, Download, AlertTriangle, CalendarCheck, MapPin, Home, Pencil, X, Check } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useRouter } from "next/navigation";

type Member = { id: string; name: string; phone: string; location: string; lodge: string | null; created_at: string; attendance_count: number; last_seen?: string };
type GuestRow = { id: string; name: string; phone: string; location: string; lodge: string | null; created_at: string };
type RecordRow = { guest_member_id: string; scanned_at: string };

export default function MembersPage() {
  const { isStaff, isAdmin, loading } = useAuth();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Member | null>(null);
  const qc = useQueryClient();

  useEffect(() => { if (!loading && !isStaff && !isAdmin) router.push("/dashboard"); }, [loading, isStaff, isAdmin, router]);

  const { data: members = [], isLoading } = useQuery<Member[]>({
    queryKey: ["members"],
    queryFn: async () => {
      const { data: guestData, error } = await supabase.from("guest_members").select("id, name, phone, location, lodge, created_at").order("created_at", { ascending: false });
      if (error) throw error;
      const { data: recordData } = await supabase.from("attendance_records").select("guest_member_id, scanned_at").not("guest_member_id", "is", null).order("scanned_at", { ascending: true });
      const records: RecordRow[] = (recordData as RecordRow[] | null) ?? [];
      return ((guestData as GuestRow[] | null) ?? []).map((m: GuestRow) => {
        const mr = records.filter((r: RecordRow) => r.guest_member_id === m.id);
        return { id: m.id, name: m.name, phone: m.phone, location: m.location, lodge: m.lodge, created_at: m.created_at, attendance_count: mr.length, last_seen: mr.at(-1)?.scanned_at };
      });
    },
  });

  const { data: totalSessions = 0 } = useQuery({
    queryKey: ["total-sessions-count"],
    queryFn: async () => { const { count } = await supabase.from("attendance_sessions").select("*", { count: "exact", head: true }); return count ?? 0; },
  });

  const { data: lastSession } = useQuery<{ id: string; title: string; created_at: string } | null>({
    queryKey: ["last-session"],
    queryFn: async () => {
      const { data } = await supabase.from("attendance_sessions").select("id, title, created_at").lt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle();
      return (data as { id: string; title: string; created_at: string } | null) ?? null;
    },
  });

  const { data: lastAttendeeIds = [] } = useQuery<string[]>({
    queryKey: ["last-session-attendees", lastSession?.id],
    enabled: !!lastSession,
    queryFn: async () => {
      const { data } = await supabase.from("attendance_records").select("guest_member_id").eq("session_id", lastSession!.id).not("guest_member_id", "is", null);
      return ((data as { guest_member_id: string }[] | null) ?? []).map(r => r.guest_member_id);
    },
  });

  const updateMember = useMutation({
    mutationFn: async (u: { id: string; name: string; phone: string; location: string; lodge: string | null }) => {
      const { error } = await (supabase.from("guest_members") as any).update({ name: u.name.trim(), phone: u.phone.trim(), location: u.location.trim(), lodge: u.lodge?.trim() || null }).eq("id", u.id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["members"] }); setEditing(null); toast.success("Member updated"); },
    onError: (e: any) => toast.error(e.message),
  });

  const absentees = members.filter(m => m.attendance_count > 0 && lastSession && !lastAttendeeIds.includes(m.id));
  const filtered = members.filter(m =>
    m.name.toLowerCase().includes(search.toLowerCase()) ||
    m.phone.includes(search) ||
    m.location.toLowerCase().includes(search.toLowerCase()) ||
    (m.lodge ?? "").toLowerCase().includes(search.toLowerCase())
  );

  const exportMembers = () => {
    const rows = [["Name","Phone","Location/Junction","Lodge","Total Attended","Last Seen","Joined"]];
    members.forEach(m => rows.push([m.name, m.phone, m.location, m.lodge ?? "", String(m.attendance_count), m.last_seen ? format(new Date(m.last_seen), "yyyy-MM-dd") : "Never", format(new Date(m.created_at), "yyyy-MM-dd")]));
    const csv = rows.map(r => r.map(c => `"${c.replace(/"/g,'""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "tcc-members.csv"; a.click();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-3xl font-bold">Members</h1><p className="mt-1 text-muted-foreground">{members.length} registered member{members.length !== 1 ? "s" : ""}</p></div>
        <button onClick={exportMembers} className="flex items-center gap-2 rounded-full border border-border bg-card/60 px-4 py-2 text-sm hover:bg-card"><Download className="h-4 w-4" /> Export</button>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[{ icon: Users, label: "Total members", value: members.length, w: false }, { icon: CalendarCheck, label: "Total sessions", value: totalSessions, w: false }, { icon: AlertTriangle, label: "Absent last service", value: absentees.length, w: true }].map(s => (
          <div key={s.label} className="glass rounded-3xl p-6">
            <div className={`grid h-11 w-11 place-items-center rounded-xl ${s.w ? "bg-amber-100 text-amber-500" : "bg-primary/10 text-primary"}`}><s.icon className="h-5 w-5" /></div>
            <div className="mt-4 text-3xl font-bold">{s.value}</div>
            <div className="text-sm text-muted-foreground">{s.label}</div>
          </div>
        ))}
      </div>

      {absentees.length > 0 && lastSession && (
        <div className="glass rounded-2xl border border-amber-400/30 bg-amber-50/50 p-5">
          <div className="mb-3 flex items-center gap-2"><AlertTriangle className="h-5 w-5 text-amber-500" /><h3 className="font-semibold text-amber-800">Absent from {lastSession.title}</h3><span className="text-xs text-amber-600">— consider following up</span></div>
          <div className="flex flex-wrap gap-2">
            {absentees.slice(0, 12).map(m => (
              <div key={m.id} className="flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1 text-xs text-amber-800 shadow-sm"><Phone className="h-3 w-3" /><span className="font-medium">{m.name}</span><span className="opacity-60">{m.phone}</span></div>
            ))}
            {absentees.length > 12 && <div className="rounded-full bg-white/70 px-3 py-1 text-xs text-amber-600">+{absentees.length - 12} more</div>}
          </div>
        </div>
      )}

      <div className="relative"><Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name, phone, location or lodge…" className="w-full rounded-2xl border border-border bg-card/60 py-3 pl-10 pr-4 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" /></div>

      <div className="glass rounded-3xl">
        {isLoading ? <div className="py-16 text-center text-sm text-muted-foreground">Loading members…</div> :
         filtered.length === 0 ? <div className="py-16 text-center text-sm text-muted-foreground">{search ? "No members match your search." : "No members yet. They appear after first check-in."}</div> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/60">
                  {["#","Name","Phone","Location / Junction","Lodge","Attended","Last seen","Joined",""].map(h => (
                    <th key={h} className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((m, i) => {
                  const absent = absentees.some(a => a.id === m.id);
                  return (
                    <tr key={m.id} className="border-b border-border/40 last:border-0 hover:bg-card/40">
                      <td className="px-4 py-3 text-muted-foreground">{i+1}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">{m.name[0]?.toUpperCase()}</div>
                          <div><div className="font-medium whitespace-nowrap">{m.name}</div>{absent && <div className="text-[10px] text-amber-500">Missed last service</div>}</div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{m.phone}</td>
                      <td className="px-4 py-3"><div className="flex items-center gap-1 text-muted-foreground whitespace-nowrap"><MapPin className="h-3 w-3 shrink-0 text-primary/50" />{m.location}</div></td>
                      <td className="px-4 py-3">{m.lodge ? <div className="flex items-center gap-1 text-muted-foreground whitespace-nowrap"><Home className="h-3 w-3 shrink-0 text-primary/50" />{m.lodge}</div> : <span className="text-muted-foreground/40">—</span>}</td>
                      <td className="px-4 py-3"><span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">{m.attendance_count}×</span></td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{m.last_seen ? formatDistanceToNow(new Date(m.last_seen), { addSuffix: true }) : "Never"}</td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{format(new Date(m.created_at), "MMM d, yyyy")}</td>
                      <td className="px-4 py-3"><button onClick={() => setEditing(m)} className="flex items-center gap-1 rounded-lg border border-border bg-card/60 px-2.5 py-1.5 text-xs hover:bg-card hover:text-primary transition-colors"><Pencil className="h-3 w-3" /> Edit</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <EditModal member={editing} loading={updateMember.isPending} onClose={() => setEditing(null)}
          onSave={u => updateMember.mutate(u)} />
      )}
    </div>
  );
}

function EditModal({ member, loading, onClose, onSave }: { member: Member; loading: boolean; onClose: () => void; onSave: (m: any) => void }) {
  const [name, setName] = useState(member.name);
  const [phone, setPhone] = useState(member.phone);
  const [location, setLocation] = useState(member.location);
  const [lodge, setLodge] = useState(member.lodge ?? "");
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background/60 p-4 backdrop-blur-sm">
      <div className="glass w-full max-w-md rounded-3xl p-6">
        <div className="mb-5 flex items-center justify-between"><h2 className="text-xl font-bold">Edit member</h2><button onClick={onClose}><X className="h-5 w-5 text-muted-foreground" /></button></div>
        <form onSubmit={e => { e.preventDefault(); onSave({ id: member.id, name, phone, location, lodge: lodge || null }); }} className="space-y-4">
          {[{ label: "Full name", type: "text", val: name, set: setName, req: true }, { label: "Phone number", type: "tel", val: phone, set: setPhone, req: true }, { label: "Location / Junction", type: "text", val: location, set: setLocation, req: true }].map(f => (
            <label key={f.label} className="block">
              <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{f.label}</span>
              <input type={f.type} value={f.val} onChange={e => f.set(e.target.value)} required={f.req}
                className="w-full rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
            </label>
          ))}
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Lodge <span className="font-normal opacity-60">(optional)</span></span>
            <input type="text" value={lodge} onChange={e => setLodge(e.target.value)}
              className="w-full rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
          </label>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} disabled={loading} className="flex-1 rounded-xl border border-border bg-card/60 py-2.5 text-sm font-medium hover:bg-card disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={loading} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50">
              <Check className="h-4 w-4" />{loading ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
