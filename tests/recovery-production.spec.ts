import { expect, test, type Page } from "@playwright/test"
import fs from "node:fs/promises"

const evidenceByPage = new WeakMap<Page, { consoleErrors: string[]; failedRequests: string[] }>()

const publicPages = ["/", "/courses", "/login", "/register"]
const protectedPages = [
  "/materials",
  "/library",
  "/quizzes",
  "/flashcards",
  "/progress",
  "/timetable",
  "/notifications",
]

test.beforeEach(async ({ page }) => {
  const consoleErrors: string[] = []
  const failedRequests: string[] = []
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text())
  })
  page.on("requestfailed", (request) => {
    failedRequests.push(`${request.method()} ${request.url()} :: ${request.failure()?.errorText || "unknown"}`)
  })
  evidenceByPage.set(page, { consoleErrors, failedRequests })
})

test("public pages load successfully and course catalogue renders", async ({ page }, testInfo) => {
  for (const route of publicPages) {
    const response = await page.goto(route, { waitUntil: "domcontentloaded" })
    expect(response, `${route} response`).not.toBeNull()
    expect(response!.status(), `${route} status`).toBeLessThan(400)
    await expect(page.locator("body")).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`public-${route === "/" ? "home" : route.slice(1)}.png`), fullPage: true })
  }

  await page.goto("/courses", { waitUntil: "networkidle" })
  await expect(page.locator("body")).toContainText(/course/i)
  await expect(page.locator("body")).toContainText("Anatomy")
  const courseCards = page.locator('[data-slot="card"]')
  expect(await courseCards.count()).toBeGreaterThan(50)
})

test("protected pages redirect unauthenticated visitors to login", async ({ page }) => {
  for (const route of protectedPages) {
    const response = await page.goto(route, { waitUntil: "domcontentloaded" })
    expect(response, `${route} response`).not.toBeNull()
    expect(response!.status(), `${route} status`).toBeLessThan(400)
    await expect(page).toHaveURL(/\/login(?:\?|$)/)
  }
})

test("material URL endpoint enforces authentication and validates input", async ({ request }) => {
  const missingPath = await request.get("/api/materials/signed-url")
  expect(missingPath.status()).toBe(401)

  const unauthenticated = await request.get("/api/materials/signed-url?path=lecture-slides/example.pdf")
  expect(unauthenticated.status()).toBe(401)

  const preview = await request.get("/api/materials/preview-url?path=lecture-slides/example.pdf")
  expect(preview.status()).toBe(401)
})

test("admin route remains protected", async ({ page }) => {
  const response = await page.goto("/admin", { waitUntil: "domcontentloaded" })
  expect(response).not.toBeNull()
  expect(response!.status()).toBeLessThan(400)
  await expect(page).toHaveURL(/\/login(?:\?|$)/)
})

test.afterEach(async ({ page }, testInfo) => {
  const runtimeEvidence = evidenceByPage.get(page) || { consoleErrors: [], failedRequests: [] }
  await testInfo.attachments.push({
    name: "runtime-evidence",
    contentType: "application/json",
    body: Buffer.from(JSON.stringify(runtimeEvidence)),
  })
  const summary = await page.evaluate(() => ({
    url: location.href,
    title: document.title,
  }))
  await fs.writeFile(testInfo.outputPath("page-summary.json"), JSON.stringify(summary, null, 2))
})
