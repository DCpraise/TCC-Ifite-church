export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      attendance_records: {
        Row: { device_info: string | null; guest_member_id: string | null; id: string; location: Json | null; scanned_at: string; session_id: string; user_id: string | null }
        Insert: { device_info?: string | null; guest_member_id?: string | null; id?: string; location?: Json | null; scanned_at?: string; session_id: string; user_id?: string | null }
        Update: { device_info?: string | null; guest_member_id?: string | null; id?: string; location?: Json | null; scanned_at?: string; session_id?: string; user_id?: string | null }
        Relationships: []
      }
      attendance_sessions: {
        Row: { created_at: string; created_by: string; description: string | null; expires_at: string; id: string; qr_token: string; title: string }
        Insert: { created_at?: string; created_by: string; description?: string | null; expires_at: string; id?: string; qr_token: string; title: string }
        Update: { created_at?: string; created_by?: string; description?: string | null; expires_at?: string; id?: string; qr_token?: string; title?: string }
        Relationships: []
      }
      guest_members: {
        Row: { created_at: string; id: string; location: string; lodge: string | null; name: string; phone: string }
        Insert: { created_at?: string; id?: string; location: string; lodge?: string | null; name: string; phone: string }
        Update: { created_at?: string; id?: string; location?: string; lodge?: string | null; name?: string; phone?: string }
        Relationships: []
      }
      profiles: {
        Row: { created_at: string; email: string; id: string; name: string }
        Insert: { created_at?: string; email: string; id: string; name: string }
        Update: { created_at?: string; email?: string; id?: string; name?: string }
        Relationships: []
      }
      user_roles: {
        Row: { created_at: string; id: string; role: "admin" | "staff" | "user"; user_id: string }
        Insert: { created_at?: string; id?: string; role: "admin" | "staff" | "user"; user_id: string }
        Update: { created_at?: string; id?: string; role?: "admin" | "staff" | "user"; user_id?: string }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: { has_role: { Args: { _role: "admin" | "staff" | "user"; _user_id: string }; Returns: boolean } }
    Enums: { app_role: "admin" | "staff" | "user" }
    CompositeTypes: { [_ in never]: never }
  }
}
