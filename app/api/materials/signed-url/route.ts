import { createClient } from "@/lib/supabase/server"
import { isPublicBrandingPath, resolveBackblazeUrl } from "@/lib/materials/resource"

const SUPABASE_PRIVATE_BUCKETS = new Set(["materials", "quiz-bank", "presentations", "research"])

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const path = searchParams.get("path") || ""
  const bucket = searchParams.get("bucket") || ""

  if (!path) return new Response("Missing path", { status: 400 })

  const isPrivateSupabaseObject = SUPABASE_PRIVATE_BUCKETS.has(bucket)
  const isExplicitSupabaseObject = Boolean(bucket)
  if (isExplicitSupabaseObject && !isPrivateSupabaseObject && bucket !== "branding") {
    return new Response("Unsupported storage bucket", { status: 400 })
  }

  // The logo and other branding assets are intentionally public. Every other
  // Backblaze path must be authenticated and match a visible published row.
  const isPublicBranding = isPublicBrandingPath(path, bucket)
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (isPrivateSupabaseObject) {
    if (!user) return new Response("Unauthorized", { status: 401 })

    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, 3600)
    if (error || !data?.signedUrl) {
      return new Response(error?.message || "Unable to create signed URL", { status: 404 })
    }
    return Response.redirect(data.signedUrl, 302)
  }

  if (!isPublicBranding) {
    if (!user) return new Response("Unauthorized", { status: 401 })

    const { data: material, error } = await supabase
      .from("materials")
      .select("id")
      .eq("storage_path", path)
      .eq("status", "published")
      .limit(1)
      .maybeSingle()
    if (error) {
      console.error("Unable to authorize material path:", error)
      return new Response("Unable to authorize document", { status: 500 })
    }
    if (!material) return new Response("Document unavailable", { status: 404 })
  }

  try {
    return Response.redirect(await resolveBackblazeUrl(path), 302)
  } catch (error) {
    console.error("Unable to resolve Backblaze material URL:", error)
    return new Response("Document unavailable", { status: 502 })
  }
}
