import { NextRequest, NextResponse } from "next/server"
import { getB2SignedUrl } from "@/lib/b2"
import { createClient } from "@/lib/supabase/server"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const path = searchParams.get("path")

    if (!path) {
      return NextResponse.json({ error: "Missing path parameter" }, { status: 400 })
    }

    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const decodedPath = decodeURIComponent(path)
    const workerUrl = process.env.CLOUDFLARE_WORKER_URL?.replace(/\/$/, "")

    if (workerUrl) {
      const encodedPath = decodedPath
        .split('/')
        .map(segment => encodeURIComponent(segment))
        .join('/')
      return NextResponse.json({ url: `${workerUrl}/${encodedPath}` })
    }

    return NextResponse.json({ url: await getB2SignedUrl(decodedPath, 3600) })
  } catch (err: unknown) {
    console.error("Error generating preview presigned URL:", err)
    return NextResponse.json({ error: "Preview unavailable" }, { status: 404 })
  }
}
