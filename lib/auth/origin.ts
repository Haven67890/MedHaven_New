const DEFAULT_SITE_ORIGIN = "https://medhaven.onrender.com"

function normalizeOrigin(value: string | null | undefined): string | null {
  if (!value) return null

  try {
    const parsed = new URL(value.trim())
    if (!/^https?:$/.test(parsed.protocol)) return null
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname === "[::1]") return null
    return parsed.origin
  } catch {
    return null
  }
}

export function getConfiguredSiteOrigin(): string | null {
  return normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL)
}

export function getRequestSiteOrigin(request: Request): string {
  return getConfiguredSiteOrigin() || new URL(request.url).origin
}

/**
 * Build the callback URL from the canonical public origin when configured.
 * A localhost value is deliberately ignored so a stale production env var
 * cannot send users away from the host that served the sign-in page.
 */
export function getAuthCallbackUrl(next?: string | null): string {
  const browserOrigin = typeof window !== "undefined" ? window.location.origin : ""
  const origin = getConfiguredSiteOrigin() || browserOrigin || DEFAULT_SITE_ORIGIN
  const callback = new URL("/api/auth/callback", origin)
  if (next) callback.searchParams.set("next", next)
  return callback.toString()
}
