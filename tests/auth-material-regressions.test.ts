import assert from "node:assert/strict"
import test from "node:test"
import { getConfiguredSiteOrigin } from "@/lib/auth/origin"
import { safeNextPath } from "@/lib/auth/redirects"
import { encodeObjectPath, resolveMaterialResource } from "@/lib/materials/resource"

test("ignores a stale localhost site URL for production origin resolution", () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL
  process.env.NEXT_PUBLIC_SITE_URL = "https://localhost:10000/"
  try {
    assert.equal(getConfiguredSiteOrigin(), null)
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL
    else process.env.NEXT_PUBLIC_SITE_URL = previous
  }
})

test("accepts the canonical production origin and strips a trailing slash", () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL
  process.env.NEXT_PUBLIC_SITE_URL = "https://medhaven.onrender.com/"
  try {
    assert.equal(getConfiguredSiteOrigin(), "https://medhaven.onrender.com")
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL
    else process.env.NEXT_PUBLIC_SITE_URL = previous
  }
})

test("allows internal next paths and rejects open redirects", () => {
  assert.equal(safeNextPath("/library?course_id=123", "/dashboard"), "/library?course_id=123")
  assert.equal(safeNextPath("https://example.com", "/dashboard"), "/dashboard")
  assert.equal(safeNextPath("//example.com", "/dashboard"), "/dashboard")
  assert.equal(safeNextPath("/api/auth/callback", "/dashboard"), "/dashboard")
})

test("encodes each Backblaze path segment once", () => {
  const path = "recommended/pharmacology/ORAL GLUCOSE LOWERING DRUGS- pharmacology.pptx"
  assert.equal(
    encodeObjectPath(path),
    "recommended/pharmacology/ORAL%20GLUCOSE%20LOWERING%20DRUGS-%20pharmacology.pptx",
  )
  assert.equal(encodeObjectPath("folder/report%20final.pdf"), "folder/report%2520final.pdf")
})

test("resolves external and unavailable material records explicitly", () => {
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
