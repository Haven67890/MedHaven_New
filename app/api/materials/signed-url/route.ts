import { getB2SignedUrl } from "@/lib/b2"
import { createClient } from "@/lib/supabase/server"

const SUPABASE_PRIVATE_BUCKETS = new Set(["materials", "quiz-bank", "presentations", "research"])

function encodeObjectPath(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/")
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const path = searchParams.get("path") || ""
  const bucket = searchParams.get("bucket") || ""

  if (!path) {
    return new Response("Missing path", { status: 400 })
  }

  const isPrivateSupabaseObject = SUPABASE_PRIVATE_BUCKETS.has(bucket)
  const isExplicitSupabaseObject = Boolean(bucket)
  if (isExplicitSupabaseObject && !isPrivateSupabaseObject && bucket !== "branding") {
    return new Response("Unsupported storage bucket", { status: 400 })
  }

  // Existing MedHaven material paths are Backblaze object keys. Only an
  // explicitly supplied Supabase bucket opts into Supabase Storage handling.
  if (!path.startsWith("branding/") || isPrivateSupabaseObject) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return new Response('Unauthorized', { status: 401 })
    }

    if (isPrivateSupabaseObject) {
      const { data, error } = await supabase.storage
        .from(bucket)
        .createSignedUrl(decodeURIComponent(path), 3600)

      if (error || !data?.signedUrl) {
        return new Response(error?.message || 'Unable to create signed URL', { status: 404 })
      }

      return Response.redirect(data.signedUrl, 302)
    }
  }

  const decodedPath = decodeURIComponent(path)
  const workerUrl = process.env.CLOUDFLARE_WORKER_URL?.replace(/\/$/, "")

  // Prefer the existing zero-bandwidth worker when configured, but retain
  // the original B2 signing path so documents remain available if the worker
  // setting is absent or temporarily unavailable.
  if (workerUrl) {
    return Response.redirect(`${workerUrl}/${encodeObjectPath(decodedPath)}`, 302)
  }

  try {
    const signedUrl = await getB2SignedUrl(decodedPath, 3600)
    return Response.redirect(signedUrl, 302)
  } catch (error) {
    console.error("Unable to resolve Backblaze material URL:", error)
    return new Response("Document unavailable", { status: 502 })
  }
}
