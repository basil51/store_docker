import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { NextRequest } from "next/server"

const fetchMock = vi.fn<typeof fetch>()

const createJsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
    },
  })

describe("storefront proxy redirects", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubEnv("MEDUSA_BACKEND_URL", "http://backend")
    vi.stubEnv("NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY", "pk_test_default")
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_REGION", "il")
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_LOCALE", "en")

    fetchMock.mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString()

      if (url.startsWith("http://backend/tenant?host=")) {
        return createJsonResponse({ tenant: null })
      }

      if (url === "http://backend/store/regions") {
        return createJsonResponse({
          regions: [
            {
              id: "reg_il",
              countries: [{ iso_2: "il" }],
            },
          ],
        })
      }

      throw new Error(`Unexpected fetch URL: ${url}`)
    })

    vi.stubGlobal("fetch", fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it("does not redirect an existing country route back to itself when the cache cookie is missing", async () => {
    const { proxy } = await import("./proxy")

    const response = await proxy(
      new NextRequest("http://localhost:8000/il?locale=he", {
        headers: {
          host: "silkroad-tec.com",
        },
      })
    )

    expect(response.headers.get("location")).toBeNull()
    expect(response.headers.get("x-middleware-next")).toBe("1")
    expect(response.cookies.get("_medusa_cache_id_default")?.value).toBeTruthy()
    expect(response.cookies.get("_medusa_locale_default")?.value).toBe("he")
  })

  it("keeps the root URL stable by rewriting internally to the default country", async () => {
    const { proxy } = await import("./proxy")

    const response = await proxy(
      new NextRequest("http://localhost:8000/", {
        headers: {
          host: "silkroad-tec.com",
        },
      })
    )

    expect(response.headers.get("location")).toBeNull()
    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "http://localhost:8000/il"
    )
  })
})