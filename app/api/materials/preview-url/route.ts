import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { resolveBackblazeUrl } from "@/lib/materials/resource"

export async function GET(request: NextRequest) {
  try {
    const path = new URL(request.url).searchParams.get("path")
    if (!path) return NextResponse.json({ error: "Missing path parameter" }, { status: 400 })

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    return NextResponse.json({ url: await resolveBackblazeUrl(path) })
  } catch (error) {
    console.error("Error generating preview presigned URL:", error)
    return NextResponse.json({ error: "Preview unavailable" }, { status: 502 })
  }
}
