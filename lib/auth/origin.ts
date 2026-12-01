import { safeNextPath } from "@/lib/auth/redirects"

const DEFAULT_SITE_ORIGIN = "https://medhaven.onrender.com"

function isLocalHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]"
}

function isDevelopment(): boolean {
  return process.env.NODE_ENV === "development"
}

function normalizeOrigin(value: string | null | undefined): string | null {
  if (!value) return null

  try {
    const parsed = new URL(value.trim())
    if (!/^https?:$/.test(parsed.protocol)) return null
    if (parsed.origin === DEFAULT_SITE_ORIGIN) return DEFAULT_SITE_ORIGIN
    if (isDevelopment() && isLocalHostname(parsed.hostname)) return parsed.origin
    // In production, only the known public origin is trusted. This prevents a
    // stale loopback value or poisoned env value from creating an open redirect.
    return null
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

  if (!isDevelopment()) return DEFAULT_SITE_ORIGIN

  try {
    const requestOrigin = new URL(request.url).origin
    const hostname = new URL(requestOrigin).hostname
    if (isLocalHostname(hostname) || requestOrigin === DEFAULT_SITE_ORIGIN) return requestOrigin
  } catch {
    // Fall through to the canonical public origin.
  }

  return DEFAULT_SITE_ORIGIN
}

function getSafeBrowserOrigin(): string | null {
  if (typeof window === "undefined") return null
  try {
    const origin = new URL(window.location.origin)
    if (origin.origin === DEFAULT_SITE_ORIGIN || (isDevelopment() && isLocalHostname(origin.hostname))) return origin.origin
  } catch {
    // Fall through to the canonical public origin.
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
