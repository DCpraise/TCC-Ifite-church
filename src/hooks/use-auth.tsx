"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";

export type AppRole = "admin" | "staff" | "user";

interface AuthCtx {
  user: User | null;
  session: Session | null;
  roles: AppRole[];
  loading: boolean;
  signOut: () => Promise<void>;
  isAdmin: boolean;
  isStaff: boolean;
}

const Ctx = createContext<AuthCtx>({
  user: null, session: null, roles: [], loading: true,
  signOut: async () => {}, isAdmin: false, isStaff: false,
});

const ADMIN_EMAIL = "chukwupraise69@gmail.com";

async function fetchRoles(userId: string, email: string): Promise<AppRole[]> {
  try {
    const { data } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    const roles = (data ?? []).map((r: any) => r.role as AppRole);
    if (email === ADMIN_EMAIL && !roles.includes("admin")) {
      await supabase.from("user_roles").upsert(
        [{ user_id: userId, role: "admin" as any }, { user_id: userId, role: "staff" as any }],
        { onConflict: "user_id,role" }
      );
      return [...new Set([...roles, "admin" as AppRole, "staff" as AppRole])];
    }
    return roles;
  } catch {
    return email === ADMIN_EMAIL ? ["admin", "staff", "user"] : [];
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    // onAuthStateChange fires immediately with the current session from storage,
    // so we use it as the single source of truth and don't rely on getSession()
    // to set loading=false (which can race against the stored session being read).
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, s) => {
      if (!mounted) return;
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        const r = await fetchRoles(s.user.id, s.user.email ?? "");
        if (mounted) setRoles(r);
      } else {
        setRoles([]);
      }
      if (mounted) setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const isAdmin = roles.includes("admin") || user?.email === ADMIN_EMAIL;
  const isStaff = isAdmin || roles.includes("staff");

  return (
    <Ctx.Provider value={{
      user, session, roles, loading,
      signOut: async () => { await supabase.auth.signOut(); },
      isAdmin, isStaff,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() { return useContext(Ctx); }
