import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

type Client = ReturnType<typeof createClient<Database>>;

let _instance: Client | null = null;

function getInstance(): Client {
  if (!_instance) {
    _instance = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        auth: {
          persistSession: true,
          storageKey: "tcc-auth",
          storage: typeof window !== "undefined" ? window.localStorage : undefined,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      }
    );
  }
  return _instance;
}

// Proxy — TypeScript sees a full Client, actual init deferred to first use (browser only)
export const supabase: Client = new Proxy({} as Client, {
  get(_t, prop) {
    const client = getInstance();
    const val = (client as any)[prop];
    return typeof val === "function" ? val.bind(client) : val;
  },
});
