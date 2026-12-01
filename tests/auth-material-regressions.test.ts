import assert from "node:assert/strict"
import test from "node:test"
import {
  getAuthCallbackUrl,
  getConfiguredSiteOrigin,
  getRequestSiteOrigin,
} from "@/lib/auth/origin"
import { safeNextPath } from "@/lib/auth/redirects"
import { getMaterialPresentationKind } from "@/components/dashboard/material-card"
import {
  encodeObjectPath,
  isPublicBrandingPath,
  resolveBackblazeUrl,
  resolveMaterialResource,
} from "@/lib/materials/resource"

function withEnv(key: string, value: string | undefined, callback: () => void) {
  const previous = process.env[key]
  if (value === undefined) delete process.env[key]
  else process.env[key] = value
  try {
    callback()
  } finally {
    if (previous === undefined) delete process.env[key]
    else process.env[key] = previous
  }
}

function withEnvs(values: Record<string, string | undefined>, callback: () => void) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]))
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  try {
    callback()
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

function withWindow(origin: string | undefined, callback: () => void) {
  const previous = (globalThis as { window?: unknown }).window
  if (origin === undefined) {
    delete (globalThis as { window?: unknown }).window
  } else {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { location: { origin } },
    })
  }
  try {
    callback()
  } finally {
    if (previous === undefined) delete (globalThis as { window?: unknown }).window
    else Object.defineProperty(globalThis, "window", { configurable: true, value: previous })
  }
}

test("production always uses the canonical origin despite stale localhost configuration and internal URLs", () => {
  withEnvs({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://localhost:10000" }, () => {
    assert.equal(
      getRequestSiteOrigin(new Request("http://localhost:10000/api/auth/callback", {
        headers: { host: "evil.example", "x-forwarded-host": "evil.example", "x-forwarded-proto": "http" },
      })),
      "https://medhaven.onrender.com",
    )
  })
})

test("production callback requests on the canonical origin remain canonical", () => {
  withEnvs({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: undefined }, () => {
    assert.equal(
      getRequestSiteOrigin(new Request("https://medhaven.onrender.com/api/auth/callback")),
      "https://medhaven.onrender.com",
    )
  })
})

test("uses the production callback URL and preserves only safe next paths", () => {
  withEnvs({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://medhaven.onrender.com/" }, () => {
    withWindow(undefined, () => {
      assert.equal(
        getAuthCallbackUrl("/library?course_id=123"),
        "https://medhaven.onrender.com/api/auth/callback?next=%2Flibrary%3Fcourse_id%3D123",
      )
      assert.equal(getAuthCallbackUrl("https://evil.example/steal"), "https://medhaven.onrender.com/api/auth/callback")
      assert.equal(getConfiguredSiteOrigin(), "https://medhaven.onrender.com")
    })
  })
})

test("ignores stale localhost and malicious host configuration without creating an unsafe redirect", () => {
  withEnvs({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://localhost:10000" }, () => {
    withWindow("https://evil.example", () => {
      assert.equal(getAuthCallbackUrl("/dashboard"), "https://medhaven.onrender.com/api/auth/callback?next=%2Fdashboard")
      assert.equal(getRequestSiteOrigin(new Request("https://evil.example/api/auth/callback")), "https://medhaven.onrender.com")
    })
  })

  withEnvs({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://evil.example" }, () => {
    assert.equal(getConfiguredSiteOrigin(), null)
    assert.equal(getRequestSiteOrigin(new Request("https://evil.example/api/auth/callback")), "https://medhaven.onrender.com")
  })
})

test("genuine local development keeps loopback origins available", () => {
  withEnvs({ NODE_ENV: "development", NEXT_PUBLIC_SITE_URL: "https://localhost:3000" }, () => {
    withWindow("https://localhost:3000", () => {
      assert.equal(getConfiguredSiteOrigin(), "https://localhost:3000")
      assert.equal(getRequestSiteOrigin(new Request("http://localhost:3000/api/auth/callback")), "https://localhost:3000")
      assert.equal(getAuthCallbackUrl("/dashboard"), "https://localhost:3000/api/auth/callback?next=%2Fdashboard")
    })
  })
})

test("allows internal next paths and rejects open redirects", () => {
  assert.equal(safeNextPath("/library?course_id=123", "/dashboard"), "/library?course_id=123")
  assert.equal(safeNextPath("https://example.com", "/dashboard"), "/dashboard")
  assert.equal(safeNextPath("//example.com", "/dashboard"), "/dashboard")
  assert.equal(safeNextPath("/api/auth/callback", "/dashboard"), "/dashboard")
})

test("encodes spaces, literal percent characters, and special characters once per path segment", () => {
  assert.equal(
    encodeObjectPath("recommended/Pharmacology/ORAL GLUCOSE [final] 100%25.pptx"),
    "recommended/Pharmacology/ORAL%20GLUCOSE%20%5Bfinal%5D%20100%2525.pptx",
  )
  assert.equal(encodeObjectPath("folder/report%20final.pdf"), "folder/report%2520final.pdf")
})

test("Cloudflare and Backblaze fallback preserve the same original object key", async () => {
  const key = "recommended/medicine/INVESTIGATING THE GI TRACT [final] 100%.pptx"
  await withEnvAsync("CLOUDFLARE_WORKER_URL", "https://worker.example/", async () => {
    assert.equal(
      await resolveBackblazeUrl(key, async () => "unused"),
      "https://worker.example/recommended/medicine/INVESTIGATING%20THE%20GI%20TRACT%20%5Bfinal%5D%20100%25.pptx",
    )
  })
  await withEnvAsync("CLOUDFLARE_WORKER_URL", undefined, async () => {
    let signedKey = ""
    assert.equal(
      await resolveBackblazeUrl(key, async (receivedKey) => {
        signedKey = receivedKey
        return "https://signed.example/object"
      }),
      "https://signed.example/object",
    )
    assert.equal(signedKey, key)
  })
})

async function withEnvAsync(key: string, value: string | undefined, callback: () => Promise<void>) {
  const previous = process.env[key]
  if (value === undefined) delete process.env[key]
  else process.env[key] = value
  try {
    await callback()
  } finally {
    if (previous === undefined) delete process.env[key]
    else process.env[key] = previous
  }
}

test("keeps branding public but does not classify guessed material paths as public", () => {
  assert.equal(isPublicBrandingPath("branding/logo.mp4"), true)
  assert.equal(isPublicBrandingPath("branding/logo.mp4", "branding"), true)
  assert.equal(isPublicBrandingPath("recommended/medicine/unknown.pdf"), false)
  assert.equal(isPublicBrandingPath("branding/logo.mp4", "materials"), false)
})

test("resolves external, Backblaze, and unavailable material records explicitly", () => {
  assert.deepEqual(
    resolveMaterialResource({ storagePath: null, sourceUrl: "https://www.youtube.com/watch?v=abcdefghijk" }),
    { kind: "external", url: "https://www.youtube.com/watch?v=abcdefghijk" },
  )
  assert.deepEqual(resolveMaterialResource({ storagePath: null, sourceUrl: null }), { kind: "unavailable" })
  assert.deepEqual(resolveMaterialResource({ storagePath: "past-questions/anatomy/CMDA Anatomy compiled PQ.pdf" }), {
    kind: "backblaze",
    path: "past-questions/anatomy/CMDA Anatomy compiled PQ.pdf",
  })
})

test("classifies material cards for video, SlideShare, external, file, and unavailable resources", () => {
  assert.equal(getMaterialPresentationKind({ type: "video", source_url: "https://youtu.be/abcdefghijk", storage_path: null }), "video")
  assert.equal(getMaterialPresentationKind({ type: "lecture_slide", source_url: "https://www.slideshare.net/example/deck", storage_path: null }), "slideshare")
  assert.equal(getMaterialPresentationKind({ type: "textbook", source_url: "https://example.org/book", storage_path: null }), "external")
  assert.equal(getMaterialPresentationKind({ type: "pdf", source_url: null, storage_path: "past-questions/file.pdf" }), "file")
  assert.equal(getMaterialPresentationKind({ type: "pdf", source_url: null, storage_path: null }), "unavailable")
})
