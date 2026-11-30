import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { getSupabaseConfig } from "@/lib/supabase/config"
import { isEmailVerified, safeNextPath } from "@/lib/auth/redirects"
import { resolveAuthenticatedDestination } from "@/lib/auth/destination"

const PUBLIC_ROUTES = ["/", "/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/features", "/courses", "/about", "/contact"]
const PUBLIC_API_ROUTES = ["/api/auth/callback", "/api/donations/verify", "/api/image-proxy", "/api/slideshare-embed"]
const PROTECTED_PREFIXES = ["/dashboard", "/library", "/materials", "/profile", "/admin", "/notifications", "/settings", "/past-questions", "/lectures", "/flashcards", "/quizzes", "/timetable", "/progress", "/marketplace", "/clinical-guides", "/tutorials", "/directory", "/donate", "/osce", "/practical"]

const matchesPrefix = (pathname: string, prefixes: string[]) => prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (pathname.startsWith("/_next") || pathname.includes(".") || pathname === "/favicon.ico") return NextResponse.next()

  let response = NextResponse.next({ request: { headers: request.headers } })
  const { supabaseUrl, supabaseAnonKey } = getSupabaseConfig()
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })
  const redirectWithCookies = (target: string) => {
    const redirectResponse = NextResponse.redirect(new URL(target, request.url))
    response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie.name, cookie.value, {
      path: cookie.path, domain: cookie.domain, maxAge: cookie.maxAge, secure: cookie.secure,
      sameSite: cookie.sameSite, expires: cookie.expires, httpOnly: cookie.httpOnly,
    }))
    return redirectResponse
  }

  const { data: { user } } = await supabase.auth.getUser()
  const isApi = pathname.startsWith("/api")
  if (isApi) {
    if (PUBLIC_API_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`))) return response
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    if (!isEmailVerified(user)) return NextResponse.json({ error: "Email verification required" }, { status: 403 })
    return response
  }

  const isPublicRoute = PUBLIC_ROUTES.includes(pathname)
  const isProtectedRoute = matchesPrefix(pathname, PROTECTED_PREFIXES)
  if (user && !isEmailVerified(user) && pathname !== "/verify-email" && pathname !== "/forgot-password" && pathname !== "/reset-password") {
    return redirectWithCookies(`/verify-email?email=${encodeURIComponent(user.email ?? "")}&next=${encodeURIComponent(safeNextPath(pathname))}`)
  }
  if (user && (pathname === "/login" || pathname === "/register")) return redirectWithCookies(await resolveAuthenticatedDestination(supabase, user.id))
  if (user && pathname === "/profile/complete" && (await resolveAuthenticatedDestination(supabase, user.id)) === "/dashboard") return redirectWithCookies("/dashboard")
  if (!user && !isPublicRoute && isProtectedRoute) return redirectWithCookies(`/login?next=${encodeURIComponent(safeNextPath(pathname))}`)

  if (user && pathname.startsWith("/admin")) {
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
    const role = String(profile?.role ?? "").toLowerCase()
    if (!["admin", "super_admin", "moderator"].includes(role)) return redirectWithCookies("/dashboard")
  }
  return response
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"] }
