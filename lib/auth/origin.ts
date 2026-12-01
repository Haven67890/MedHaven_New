import { safeNextPath } from "@/lib/auth/redirects"

const DEFAULT_SITE_ORIGIN = "https://medhaven.onrender.com"

function isLocalHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]"
}

function normalizeOrigin(value: string | null | undefined): string | null {
  if (!value) return null

  try {
    const parsed = new URL(value.trim())
    if (!/^https?:$/.test(parsed.protocol)) return null
    if (isLocalHostname(parsed.hostname)) return null
    // Only the known production origin is trusted as a non-local configured
    // origin. This prevents a poisoned env value from creating an open redirect.
    return parsed.origin === DEFAULT_SITE_ORIGIN ? DEFAULT_SITE_ORIGIN : null
  } catch {
    return null
  }
}

export function getConfiguredSiteOrigin(): string | null {
  return normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL)
}

export function getRequestSiteOrigin(request: Request): string {
  const configuredOrigin = getConfiguredSiteOrigin()
  if (configuredOrigin) return configuredOrigin

  try {
    const requestOrigin = new URL(request.url).origin
    const hostname = new URL(requestOrigin).hostname
    if (isLocalHostname(hostname) || requestOrigin === DEFAULT_SITE_ORIGIN) return requestOrigin
  } catch {
    // Fall through to the known production origin.
  }

  return DEFAULT_SITE_ORIGIN
}

function getSafeBrowserOrigin(): string | null {
  if (typeof window === "undefined") return null
  try {
    const origin = new URL(window.location.origin)
    if (isLocalHostname(origin.hostname) || origin.origin === DEFAULT_SITE_ORIGIN) return origin.origin
  } catch {
    // Fall through to the known production origin.
  }
  return null
}

/**
 * Build the callback URL from the canonical public origin when configured.
 * A localhost or untrusted value is deliberately ignored so a stale or
 * poisoned production env var cannot send users away from the sign-in host.
 */
export function getAuthCallbackUrl(next?: string | null): string {
  const origin = getConfiguredSiteOrigin() || getSafeBrowserOrigin() || DEFAULT_SITE_ORIGIN
  const callback = new URL("/api/auth/callback", origin)
  const nextPath = safeNextPath(next, "")
  if (nextPath) callback.searchParams.set("next", nextPath)
  return callback.toString()
}
