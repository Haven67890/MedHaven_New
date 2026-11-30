import type { SupabaseClient } from "@supabase/supabase-js"

export type AuthenticatedDestination = "/profile/complete" | "/dashboard"

/**
 * Resolve the post-auth destination for the standalone medical-student app.
 * Institutional workspace membership is intentionally not part of access control.
 */
export async function resolveAuthenticatedDestination(
  supabase: SupabaseClient,
  userId: string,
): Promise<AuthenticatedDestination> {
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("current_level")
    .eq("id", userId)
    .maybeSingle()

  if (error || !profile?.current_level) return "/profile/complete"
  return "/dashboard"
}
