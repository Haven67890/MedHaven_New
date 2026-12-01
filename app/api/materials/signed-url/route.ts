import { createClient } from "@/lib/supabase/server"
import { resolveBackblazeUrl, encodeObjectPath } from "@/lib/materials/resource"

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

  // Existing material storage_path values are Backblaze object keys. Supabase
  // Storage is used only when the caller explicitly supplies a private bucket.
  if (isPrivateSupabaseObject) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return new Response("Unauthorized", { status: 401 })

    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, 3600)
    if (error || !data?.signedUrl) {
      return new Response(error?.message || "Unable to create signed URL", { status: 404 })
    }
    return Response.redirect(data.signedUrl, 302)
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response("Unauthorized", { status: 401 })

  try {
    return Response.redirect(await resolveBackblazeUrl(path), 302)
  } catch (error) {
    console.error("Unable to resolve Backblaze material URL:", error)
    return new Response("Document unavailable", { status: 502 })
  }
}

export { encodeObjectPath }
