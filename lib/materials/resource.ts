import { getB2SignedUrl } from "@/lib/b2"

export type MaterialResource = {
  storagePath?: string | null
  sourceUrl?: string | null
}

export type ResolvedMaterialResource =
  | { kind: "backblaze"; path: string }
  | { kind: "external"; url: string }
  | { kind: "unavailable" }

export function isHttpUrl(value: string | null | undefined): value is string {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:"
  } catch {
    return false
  }
}

export function resolveMaterialResource(material: MaterialResource): ResolvedMaterialResource {
  const storagePath = material.storagePath?.trim()
  const sourceUrl = material.sourceUrl?.trim()

  if (storagePath) {
    if (isHttpUrl(storagePath)) return { kind: "external", url: storagePath }
    return { kind: "backblaze", path: storagePath }
  }

  if (isHttpUrl(sourceUrl)) return { kind: "external", url: sourceUrl }
  return { kind: "unavailable" }
}

/** URLSearchParams already decodes the query value once; do not decode it again. */
export function encodeObjectPath(path: string): string {
  return path.split("/").map((segment) => encodeURIComponent(segment)).join("/")
}

export function materialSignedPath(path: string): string {
  return `/api/materials/signed-url?path=${encodeURIComponent(path)}`
}

export function isPublicBrandingPath(path: string, bucket = ""): boolean {
  return (bucket === "" || bucket === "branding") && path.startsWith("branding/")
}

export async function resolveBackblazeUrl(
  path: string,
  fallbackSigner: (key: string, expiresIn: number) => Promise<string> = getB2SignedUrl,
): Promise<string> {
  const workerUrl = process.env.CLOUDFLARE_WORKER_URL?.trim().replace(/\/$/, "")
  if (workerUrl) return `${workerUrl}/${encodeObjectPath(path)}`
  return fallbackSigner(path, 3600)
}
