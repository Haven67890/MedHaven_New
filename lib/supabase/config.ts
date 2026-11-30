export function getSupabaseConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  if (!supabaseUrl) throw new Error("NEXT_PUBLIC_SUPABASE_URL environment variable is missing")
  if (supabaseUrl !== "https://fexsfbdvewlmvzfnwqul.supabase.co") throw new Error("NEXT_PUBLIC_SUPABASE_URL must use the configured Supabase project URL")
  if (!supabaseAnonKey) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY environment variable is missing")
  if (supabaseUrl.includes("/rest/v1")) throw new Error("NEXT_PUBLIC_SUPABASE_URL must be the project URL, not a REST endpoint")
  return { supabaseUrl, supabaseAnonKey }
}
