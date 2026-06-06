"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import QRCode from "qrcode";
import { toast } from "sonner";
import {
  Plus, Download, Users, Clock, Copy, X, Maximize2, Share2, Printer,
  ChevronRight, Timer, StopCircle, AlertCircle, Trash2, ShieldCheck,
  ShieldOff, UserCog, Search, Mail,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useRouter } from "next/navigation";

type Session = { id: string; title: string; description?: string | null; qr_token: string; expires_at: string; created_at: string; attendance_records?: { count: number }[] };
type AttendeeRecord = { id: string; scanned_at: string; user_id: string | null; guest_member_id: string | null; profiles?: any; guest_members?: any };
type ConfirmAction = { type: "close"|"delete"; session: Session } | null;

// Safe UUID generator — works on HTTP and older browsers
function generateToken(): string {
  const arr = new Uint8Array(16);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  arr[6] = (arr[6] & 0x0f) | 0x40;
  arr[8] = (arr[8] & 0x3f) | 0x80;
  const h = Array.from(arr).map(b => b.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}-${Date.now().toString(36)}`;
}

export default function AdminPage() {
  const { user, isStaff, isAdmin, loading } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"sessions"|"roles">("sessions");
  const [showCreate, setShowCreate] = useState(false);
  const [activeQR, setActiveQR] = useState<Session | null>(null);
  const [viewingSession, setViewingSession] = useState<Session | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  useEffect(() => { if (!loading && !isStaff && !isAdmin) router.push("/dashboard"); }, [loading, isStaff, isAdmin, router]);

  const { data: sessions = [] } = useQuery<Session[]>({
    queryKey: ["sessions"],
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase.from("attendance_sessions").select("*, attendance_records(count)").order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Session[];
    },
  });

  const createSession = useMutation({
    mutationFn: async ({ title, description, minutes }: any) => {
      const qr_token = generateToken();
      const expires_at = new Date(Date.now() + minutes * 60 * 1000).toISOString();
      const { data, error } = await (supabase.from("attendance_sessions") as any).insert({ title, description, qr_token, expires_at, created_by: user!.id }).select().single();
      if (error) throw error;
      return data as Session;
    },
    onSuccess: (s) => { qc.invalidateQueries({ queryKey: ["sessions"] }); setShowCreate(false); setActiveQR(s); toast.success("Session created!"); },
    onError: (e: any) => toast.error(e.message),
  });

  const extendSession = useMutation({
    mutationFn: async ({ id, minutes }: { id: string; minutes: number }) => {
      const { data: cur, error: fetchErr } = await supabase.from("attendance_sessions").select("expires_at").eq("id", id).single();
      if (fetchErr) throw fetchErr;
      const base = cur && new Date((cur as any).expires_at) > new Date() ? new Date((cur as any).expires_at) : new Date();
      const expires_at = new Date(base.getTime() + minutes * 60 * 1000).toISOString();
      const { error } = await (supabase.from("attendance_sessions") as any).update({ expires_at }).eq("id", id);
      if (error) throw error;
      return expires_at;
    },
    onSuccess: (exp) => { qc.invalidateQueries({ queryKey: ["sessions"] }); toast.success(`Extended — expires ${formatDistanceToNow(new Date(exp), { addSuffix: true })}`); },
    onError: (e: any) => toast.error(e.message),
  });

  const closeSession = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase.from("attendance_sessions") as any).update({ expires_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sessions"] }); setConfirmAction(null); toast.success("Session stopped"); },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteSession = useMutation({
    mutationFn: async (id: string) => {
      const { error: r } = await (supabase.from("attendance_records") as any).delete().eq("session_id", id);
      if (r) throw r;
      const { error: s } = await (supabase.from("attendance_sessions") as any).delete().eq("id", id);
      if (s) throw s;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sessions"] }); setConfirmAction(null); toast.success("Session deleted"); },
    onError: (e: any) => toast.error(e.message),
  });

  const active = sessions.filter(s => new Date(s.expires_at) > new Date());
  const past = sessions.filter(s => new Date(s.expires_at) <= new Date());

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div><h1 className="text-3xl font-bold">Admin</h1><p className="mt-1 text-muted-foreground">Sessions and team management</p></div>
        {tab === "sessions" && (
          <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-lg shadow-primary/30 hover:opacity-90">
            <Plus className="h-4 w-4" /> New session
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-2xl border border-border bg-card/40 p-1 w-fit">
        {[{ k: "sessions", l: "Sessions" }, ...(isAdmin ? [{ k: "roles", l: "Role Management" }] : [])].map(t => (
          <button key={t.k} onClick={() => setTab(t.k as any)}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-all ${tab === t.k ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
            {t.l}
          </button>
        ))}
      </div>

      {tab === "sessions" && (
        <div className="space-y-8">
          {active.length > 0 && (
            <div>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary">
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-primary" /> Live now
              </h2>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {active.map(s => <SessionCard key={s.id} session={s} onShowQR={() => setActiveQR(s)} onViewAttendees={() => setViewingSession(s)} onExtend={m => extendSession.mutate({ id: s.id, minutes: m })} onClose={() => setConfirmAction({ type: "close", session: s })} onDelete={() => setConfirmAction({ type: "delete", session: s })} onExport={() => exportCsv(s.id, s.title)} extendPending={extendSession.isPending} />)}
              </div>
            </div>
          )}
          {past.length > 0 && (
            <div>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Past sessions</h2>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {past.map(s => <SessionCard key={s.id} session={s} onShowQR={() => setActiveQR(s)} onViewAttendees={() => setViewingSession(s)} onExtend={m => extendSession.mutate({ id: s.id, minutes: m })} onClose={() => setConfirmAction({ type: "close", session: s })} onDelete={() => setConfirmAction({ type: "delete", session: s })} onExport={() => exportCsv(s.id, s.title)} extendPending={extendSession.isPending} />)}
              </div>
            </div>
          )}
          {sessions.length === 0 && <div className="glass rounded-3xl p-16 text-center text-muted-foreground"><Plus className="mx-auto mb-3 h-10 w-10 opacity-30" /><p>No sessions yet. Create your first one.</p></div>}
        </div>
      )}

      {tab === "roles" && isAdmin && <RoleManagement currentUserId={user!.id} />}

      {showCreate && <CreateModal onClose={() => setShowCreate(false)} onCreate={p => createSession.mutate(p)} loading={createSession.isPending} />}
      {activeQR && <QRModal session={activeQR} onClose={() => setActiveQR(null)} />}
      {viewingSession && <AttendeesModal session={viewingSession} onClose={() => setViewingSession(null)} />}
      {confirmAction && (
        <ConfirmModal
          title={confirmAction.type === "delete" ? "Delete session?" : "Stop session?"}
          description={confirmAction.type === "delete" ? `Permanently delete "${confirmAction.session.title}" and all its attendance records?` : `Stop "${confirmAction.session.title}" from accepting check-ins?`}
          confirmLabel={confirmAction.type === "delete" ? "Delete permanently" : "Stop session"}
          loading={deleteSession.isPending || closeSession.isPending}
          onCancel={() => setConfirmAction(null)}
          onConfirm={() => confirmAction.type === "delete" ? deleteSession.mutate(confirmAction.session.id) : closeSession.mutate(confirmAction.session.id)}
        />
      )}
    </div>
  );
}

function SessionCard({ session: s, onShowQR, onViewAttendees, onExtend, onClose, onDelete, onExport, extendPending }: any) {
  const expired = new Date(s.expires_at) < new Date();
  const count = s.attendance_records?.[0]?.count ?? 0;
  const [showExtend, setShowExtend] = useState(false);
  return (
    <div className="glass flex flex-col gap-4 rounded-3xl p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{s.title}</h3>
          {s.description && <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{s.description}</p>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${expired ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}>{expired ? "Ended" : "Live"}</span>
          <button onClick={onDelete} className="rounded-lg p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"><Trash2 className="h-3.5 w-3.5" /></button>
        </div>
      </div>
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <button onClick={onViewAttendees} className="flex items-center gap-1 hover:text-primary transition-colors"><Users className="h-3 w-3" /> {count} attended <ChevronRight className="h-3 w-3" /></button>
        <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{expired ? `Ended ${formatDistanceToNow(new Date(s.expires_at), { addSuffix: true })}` : `Expires ${formatDistanceToNow(new Date(s.expires_at), { addSuffix: true })}`}</span>
      </div>
      <div className="flex gap-2">
        <button onClick={onShowQR} className="flex-1 rounded-xl bg-primary py-2 text-xs font-medium text-primary-foreground hover:opacity-90">{expired ? "View QR" : "Show QR"}</button>
        <button onClick={onViewAttendees} className="rounded-xl border border-border bg-card/60 px-3 py-2 hover:bg-card"><Users className="h-3.5 w-3.5" /></button>
        <button onClick={onExport} className="rounded-xl border border-border bg-card/60 px-3 py-2 hover:bg-card"><Download className="h-3.5 w-3.5" /></button>
      </div>
      <div className="flex gap-2 border-t border-border/60 pt-3">
        <button onClick={() => setShowExtend(!showExtend)} disabled={extendPending} className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-border bg-card/60 py-1.5 text-xs hover:bg-card disabled:opacity-50">
          <Timer className="h-3 w-3" /> {expired ? "Reopen" : "Extend"}
        </button>
        {!expired && <button onClick={onClose} className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-destructive/30 bg-destructive/5 py-1.5 text-xs text-destructive hover:bg-destructive/10"><StopCircle className="h-3 w-3" /> Stop now</button>}
      </div>
      {showExtend && (
        <div className="space-y-1.5">
          <p className="text-[10px] text-muted-foreground">{expired ? "Reopen for:" : "Add time:"}</p>
          <div className="flex gap-2">
            {[15, 30, 60, 120].map(m => (
              <button key={m} onClick={() => { onExtend(m); setShowExtend(false); }} disabled={extendPending}
                className="flex-1 rounded-xl bg-primary/10 py-1.5 text-xs font-medium text-primary hover:bg-primary/20 disabled:opacity-50">
                {m >= 60 ? `${m/60}h` : `${m}m`}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function QRModal({ session, onClose }: { session: Session; onClose: () => void }) {
  const [dataUrl, setDataUrl] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const expired = new Date(session.expires_at) < new Date();
  const scanUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/checkin?token=${session.qr_token}`;
  useEffect(() => { QRCode.toDataURL(scanUrl, { width: 600, margin: 2, color: { dark: "#3b1d8a", light: "#ffffff" } }).then(setDataUrl); }, [scanUrl]);
  if (fullscreen) return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-white">
      <button onClick={() => setFullscreen(false)} className="absolute right-4 top-4 rounded-full bg-black/10 p-2"><X className="h-5 w-5" /></button>
      <p className="mb-4 text-lg font-bold text-gray-800">{session.title}</p>
      {dataUrl && <img src={dataUrl} alt="QR" className="w-[min(90vw,90vh)]" />}
      <p className="mt-4 text-sm text-gray-500">Scan with phone camera · The Crowned Church</p>
    </div>
  );
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background/60 p-4 backdrop-blur-sm">
      <div className="glass w-full max-w-md rounded-3xl p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold">{session.title}</h2>
            <p className="text-xs text-muted-foreground">{expired ? "Session ended" : `Expires ${formatDistanceToNow(new Date(session.expires_at), { addSuffix: true })}`}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setFullscreen(true)} className="rounded-lg border border-border p-2 hover:bg-card"><Maximize2 className="h-4 w-4" /></button>
            <button onClick={onClose}><X className="h-5 w-5 text-muted-foreground" /></button>
          </div>
        </div>
        {expired && <div className="mb-3 flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground"><AlertCircle className="h-3.5 w-3.5" />Session ended — members can no longer check in.</div>}
        <div className="grid place-items-center rounded-2xl bg-white p-4 shadow-inner">
          {dataUrl ? <img src={dataUrl} alt="QR" className="h-72 w-72" /> : <div className="h-72 w-72 animate-pulse rounded-xl bg-muted" />}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={() => { navigator.clipboard.writeText(scanUrl); toast.success("Link copied"); }} className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card/60 py-2.5 text-xs font-medium hover:bg-card"><Copy className="h-3.5 w-3.5" /> Copy link</button>
          <button onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`✝️ *${session.title}* — TCC Attendance\nScan to mark attendance:\n${scanUrl}`)}`, "_blank")} className="flex items-center justify-center gap-2 rounded-xl bg-[#25D366] py-2.5 text-xs font-medium text-white hover:opacity-90"><Share2 className="h-3.5 w-3.5" /> WhatsApp</button>
          <button onClick={() => { const w = window.open("","_blank")!; w.document.write(`<html><body style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;font-family:sans-serif;gap:16px"><img src="${dataUrl}" style="width:320px"/><h2>${session.title}</h2><p>Scan to mark attendance · The Crowned Church</p></body></html>`); w.print(); }} className="col-span-2 flex items-center justify-center gap-2 rounded-xl border border-border bg-card/60 py-2.5 text-xs font-medium hover:bg-card"><Printer className="h-3.5 w-3.5" /> Print QR</button>
        </div>
      </div>
    </div>
  );
}

function AttendeesModal({ session, onClose }: { session: Session; onClose: () => void }) {
  const { data: records = [], isLoading } = useQuery<AttendeeRecord[]>({
    queryKey: ["attendees", session.id],
    queryFn: async () => {
      // Step 1: fetch attendance records
      const { data: rows, error } = await supabase.from("attendance_records")
        .select("id, scanned_at, user_id, guest_member_id")
        .eq("session_id", session.id).order("scanned_at");
      if (error) throw error;
      if (!rows || rows.length === 0) return [];

      // Step 2: fetch profiles and guests separately (avoids RLS join restrictions)
      const userIds = rows.filter((r: any) => r.user_id).map((r: any) => r.user_id);
      const guestIds = rows.filter((r: any) => r.guest_member_id).map((r: any) => r.guest_member_id);

      const [profilesRes, guestsRes] = await Promise.all([
        userIds.length > 0
          ? supabase.from("profiles").select("id, name, email").in("id", userIds)
          : Promise.resolve({ data: [] }),
        guestIds.length > 0
          ? supabase.from("guest_members").select("id, name, phone").in("id", guestIds)
          : Promise.resolve({ data: [] }),
      ]);

      const profileMap: Record<string, any> = {};
      (profilesRes.data ?? []).forEach((p: any) => { profileMap[p.id] = p; });
      const guestMap: Record<string, any> = {};
      (guestsRes.data ?? []).forEach((g: any) => { guestMap[g.id] = g; });

      return rows.map((r: any) => ({
        ...r,
        profiles: r.user_id ? profileMap[r.user_id] ?? null : null,
        guest_members: r.guest_member_id ? guestMap[r.guest_member_id] ?? null : null,
      })) as AttendeeRecord[];
    },
  });
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background/60 p-4 backdrop-blur-sm">
      <div className="glass flex w-full max-w-lg flex-col rounded-3xl" style={{ maxHeight: "85vh" }}>
        <div className="flex items-center justify-between border-b border-border/60 p-5">
          <div><h2 className="text-xl font-bold">{session.title}</h2><p className="text-xs text-muted-foreground">{records.length} attended</p></div>
          <div className="flex items-center gap-2">
            <button onClick={() => exportCsv(session.id, session.title)} className="flex items-center gap-1.5 rounded-xl border border-border bg-card/60 px-3 py-1.5 text-xs hover:bg-card"><Download className="h-3.5 w-3.5" /> Export</button>
            <button onClick={onClose}><X className="h-5 w-5 text-muted-foreground" /></button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {isLoading ? <div className="py-8 text-center text-sm text-muted-foreground">Loading…</div> :
           records.length === 0 ? <div className="py-12 text-center text-sm text-muted-foreground">No one has checked in yet.</div> : (
            <div className="space-y-2">
              {records.map((r, i) => {
                const isGuest = !r.user_id;
                const name = isGuest ? r.guest_members?.name : r.profiles?.name;
                const contact = isGuest ? r.guest_members?.phone : r.profiles?.email;
                return (
                  <div key={r.id} className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card/40 px-4 py-3">
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">{i+1}</div>
                    <div className="min-w-0 flex-1"><div className="truncate font-medium">{name ?? "Unknown"}</div><div className="truncate text-xs text-muted-foreground">{contact}</div></div>
                    <div className="shrink-0 text-right"><div className="text-xs text-muted-foreground">{format(new Date(r.scanned_at), "HH:mm")}</div><div className={`text-[10px] ${isGuest ? "text-accent" : "text-primary"}`}>{isGuest ? "Guest" : "Member"}</div></div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="border-t border-border/60 px-5 py-3 text-xs text-muted-foreground">
          {format(new Date(session.created_at), "MMM d, yyyy")} · {format(new Date(session.created_at), "HH:mm")} – {format(new Date(session.expires_at), "HH:mm")}
        </div>
      </div>
    </div>
  );
}

function CreateModal({ onClose, onCreate, loading }: any) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [minutes, setMinutes] = useState(60);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background/60 p-4 backdrop-blur-sm">
      <div className="glass w-full max-w-md rounded-3xl p-6">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-bold">New session</h2><button onClick={onClose}><X className="h-5 w-5 text-muted-foreground" /></button></div>
        <form onSubmit={e => { e.preventDefault(); onCreate({ title, description, minutes }); }} className="space-y-4">
          <div><label className="mb-1 block text-xs font-medium text-muted-foreground">Title</label><input value={title} onChange={e => setTitle(e.target.value)} required placeholder="Sunday Service" className="w-full rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-primary" /></div>
          <div><label className="mb-1 block text-xs font-medium text-muted-foreground">Description (optional)</label><textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} className="w-full rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-primary" /></div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Duration</label>
            <div className="mb-2 flex gap-2">
              {[{l:"1hr",v:60},{l:"2hr",v:120},{l:"3hr",v:180}].map(p => <button key={p.v} type="button" onClick={() => setMinutes(p.v)} className={`flex-1 rounded-xl py-2 text-xs font-medium ${minutes===p.v?"bg-primary text-primary-foreground":"border border-border bg-card/60 hover:bg-card"}`}>{p.l}</button>)}
            </div>
            <div className="flex items-center gap-2"><input type="number" min={1} max={1440} value={minutes} onChange={e => setMinutes(Number(e.target.value))} required className="w-full rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-primary" /><span className="shrink-0 text-sm text-muted-foreground">min</span></div>
          </div>
          <button disabled={loading} className="w-full rounded-xl bg-primary py-3 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50">{loading ? "Creating…" : "Create & generate QR"}</button>
        </form>
      </div>
    </div>
  );
}

function ConfirmModal({ title, description, confirmLabel, loading, onCancel, onConfirm }: any) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background/60 p-4 backdrop-blur-sm">
      <div className="glass w-full max-w-sm rounded-3xl p-6">
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
        <div className="mt-6 flex gap-3">
          <button onClick={onCancel} disabled={loading} className="flex-1 rounded-xl border border-border bg-card/60 py-2.5 text-sm font-medium hover:bg-card disabled:opacity-50">Cancel</button>
          <button onClick={onConfirm} disabled={loading} className="flex-1 rounded-xl bg-destructive py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50">{loading ? "Please wait…" : confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

function RoleManagement({ currentUserId }: { currentUserId: string }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const { data: users = [], isLoading } = useQuery<any[]>({
    queryKey: ["staff-users"],
    queryFn: async () => {
      const { data: profiles } = await supabase.from("profiles").select("id, name, email").order("name");
      const { data: roles } = await supabase.from("user_roles").select("user_id, role");
      const roleMap: Record<string, string[]> = {};
      (roles ?? []).forEach((r: any) => { if (!roleMap[r.user_id]) roleMap[r.user_id] = []; roleMap[r.user_id].push(r.role); });
      return (profiles ?? []).map((p: any) => ({ ...p, roles: roleMap[p.id] ?? ["user"] }));
    },
  });

  const grant = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      const { error } = await (supabase.from("user_roles") as any).upsert({ user_id: userId, role }, { onConflict: "user_id,role" });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["staff-users"] }); toast.success("Role granted"); },
    onError: (e: any) => toast.error(e.message),
  });

  const revoke = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      const { error } = await (supabase.from("user_roles") as any).delete().eq("user_id", userId).eq("role", role);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["staff-users"] }); toast.success("Role revoked"); },
    onError: (e: any) => toast.error(e.message),
  });

  const filtered = users.filter(u => u.name?.toLowerCase().includes(search.toLowerCase()) || u.email?.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h2 className="text-xl font-bold flex items-center gap-2"><UserCog className="h-5 w-5 text-primary" /> Team & Roles</h2><p className="mt-1 text-sm text-muted-foreground">Grant or revoke Admin and Staff access.</p></div>
        <button onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/auth`); toast.success("Invite link copied!"); }} className="flex items-center gap-2 rounded-full border border-border bg-card/60 px-4 py-2 text-sm hover:bg-card"><Mail className="h-4 w-4" /> Copy invite link</button>
      </div>
      <div className="glass rounded-2xl p-4">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Role permissions</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {[{r:"Admin",d:"Full access: sessions, members, analytics, roles",c:"text-primary"},{r:"Staff",d:"Create sessions, view members and attendance",c:"text-accent"},{r:"Member",d:"Can scan QR and view their own dashboard",c:"text-muted-foreground"}].map(x => (
            <div key={x.r} className="rounded-xl border border-border/60 bg-card/40 px-3 py-2"><div className={`text-sm font-semibold ${x.c}`}>{x.r}</div><div className="mt-0.5 text-xs text-muted-foreground">{x.d}</div></div>
          ))}
        </div>
      </div>
      <div className="relative"><Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name or email…" className="w-full rounded-2xl border border-border bg-card/60 py-3 pl-10 pr-4 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" /></div>
      <div className="glass rounded-3xl overflow-hidden">
        {isLoading ? <div className="py-12 text-center text-sm text-muted-foreground">Loading users…</div> :
         filtered.length === 0 ? <div className="py-12 text-center text-sm text-muted-foreground">{search ? "No users match." : "No users yet."}</div> : (
          <div className="divide-y divide-border/40">
            {filtered.map((u: any) => {
              const isMe = u.id === currentUserId;
              const hasAdmin = u.roles.includes("admin");
              const hasStaff = u.roles.includes("staff");
              return (
                <div key={u.id} className="flex items-center gap-4 px-5 py-4 hover:bg-card/30">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary to-accent text-sm font-bold text-primary-foreground">{u.name?.[0]?.toUpperCase() ?? u.email?.[0]?.toUpperCase()}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="truncate font-medium">{u.name || "—"}</span>{isMe && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">You</span>}</div>
                    <div className="truncate text-xs text-muted-foreground">{u.email}</div>
                  </div>
                  <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                    {u.roles.filter((r: string) => r !== "user").map((r: string) => <span key={r} className="rounded-full border border-border bg-primary/10 px-2.5 py-0.5 text-xs font-medium capitalize text-primary">{r}</span>)}
                    {u.roles.every((r: string) => r === "user") && <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">Member</span>}
                  </div>
                  {!isMe && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button onClick={() => hasAdmin ? revoke.mutate({ userId: u.id, role: "admin" }) : grant.mutate({ userId: u.id, role: "admin" })}
                        className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${hasAdmin ? "border-primary/30 bg-primary/10 text-primary hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30" : "border-border bg-card/60 text-muted-foreground hover:bg-primary/10 hover:text-primary hover:border-primary/30"}`}>
                        {hasAdmin ? <ShieldOff className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}{hasAdmin ? "Remove Admin" : "Make Admin"}
                      </button>
                      {!hasAdmin && (
                        <button onClick={() => hasStaff ? revoke.mutate({ userId: u.id, role: "staff" }) : grant.mutate({ userId: u.id, role: "staff" })}
                          className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${hasStaff ? "border-amber-300 bg-amber-50 text-amber-700 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30" : "border-border bg-card/60 text-muted-foreground hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300"}`}>
                          {hasStaff ? <ShieldOff className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}{hasStaff ? "Remove Staff" : "Make Staff"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

async function exportCsv(sessionId: string, sessionTitle: string) {
  const { data: attendanceRows, error } = await supabase.from("attendance_records")
    .select("scanned_at, user_id, guest_member_id")
    .eq("session_id", sessionId).order("scanned_at");
  if (error) { toast.error(error.message); return; }
  if (!attendanceRows || attendanceRows.length === 0) { toast.error("No records to export."); return; }

  const userIds = attendanceRows.filter((r: any) => r.user_id).map((r: any) => r.user_id);
  const guestIds = attendanceRows.filter((r: any) => r.guest_member_id).map((r: any) => r.guest_member_id);

  const [profilesRes, guestsRes] = await Promise.all([
    userIds.length > 0 ? supabase.from("profiles").select("id, name, email").in("id", userIds) : Promise.resolve({ data: [] }),
    guestIds.length > 0 ? supabase.from("guest_members").select("id, name, phone").in("id", guestIds) : Promise.resolve({ data: [] }),
  ]);

  const profileMap: Record<string, any> = {};
  (profilesRes.data ?? []).forEach((p: any) => { profileMap[p.id] = p; });
  const guestMap: Record<string, any> = {};
  (guestsRes.data ?? []).forEach((g: any) => { guestMap[g.id] = g; });

  const data = attendanceRows.map((r: any) => ({
    ...r,
    profiles: r.user_id ? profileMap[r.user_id] ?? null : null,
    guest_members: r.guest_member_id ? guestMap[r.guest_member_id] ?? null : null,
  }));

  const rows = [["#","Name","Contact","Type","Checked In"]];
  data.forEach((r: any, i: number) => {
    const isGuest = !r.user_id;
    rows.push([String(i+1), isGuest ? r.guest_members?.name ?? "" : r.profiles?.name ?? "", isGuest ? r.guest_members?.phone ?? "" : r.profiles?.email ?? "", isGuest ? "Guest" : "Member", format(new Date(r.scanned_at), "yyyy-MM-dd HH:mm:ss")]);
  });
  const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g,'""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `${sessionTitle.replace(/\s+/g,"-")}-attendance.csv`;
  a.click();
  toast.success("CSV exported");
}
