import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { isPublicBrandingPath, resolveBackblazeUrl } from "@/lib/materials/resource"

export async function GET(request: NextRequest) {
  try {
    const path = new URL(request.url).searchParams.get("path")
    if (!path) return NextResponse.json({ error: "Missing path parameter" }, { status: 400 })

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!isPublicBrandingPath(path) && !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (!isPublicBrandingPath(path)) {
      const { data: material, error } = await supabase
        .from("materials")
        .select("id")
        .eq("storage_path", path)
        .eq("status", "published")
        .limit(1)
        .maybeSingle()
      if (error) {
        console.error("Unable to authorize material preview path:", error)
        return NextResponse.json({ error: "Unable to authorize preview" }, { status: 500 })
      }
      if (!material) return NextResponse.json({ error: "Preview unavailable" }, { status: 404 })
    }

    return NextResponse.json({ url: await resolveBackblazeUrl(path) })
  } catch (error) {
    console.error("Error generating preview presigned URL:", error)
    return NextResponse.json({ error: "Preview unavailable" }, { status: 502 })
  }
}
