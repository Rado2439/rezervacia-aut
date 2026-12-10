import { createClient } from "@supabase/supabase-js";

/** Ten istý Supabase projekt ako Dovolenky a Prezenčka (verejný „anon“ kľúč – do prehliadača patrí). */
export const SUPABASE_URL = "https://bgkyrxfsenxvodtoffei.supabase.co";
export const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJna3lyeGZzZW54dm9kdG9mZmVpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5MzkwMTcsImV4cCI6MjEwNjUxNTAxN30.0t5aTgQI0NOJCNaHTJQROo3dpvcHG8mCmlpjTerQDXU";

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
