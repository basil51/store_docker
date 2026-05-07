import { describe, expect, it } from "vitest"

import {
  normalizeStorefrontImageUrl,
  shouldBypassNextImageOptimization,
} from "./image-url"

describe("normalizeStorefrontImageUrl", () => {
  it("rewrites local MinIO URLs to the public media host for phase-16 localhost deployments", () => {
    const originalBaseUrl = process.env.NEXT_PUBLIC_BASE_URL
    process.env.NEXT_PUBLIC_BASE_URL = "http://store.sparkco.localhost"

    expect(
      normalizeStorefrontImageUrl(
        "http://127.0.0.1:9100/medusa/example.webp"
      )
    ).toBe("http://media.store.sparkco.localhost/medusa/example.webp")

    process.env.NEXT_PUBLIC_BASE_URL = originalBaseUrl
  })

  it("leaves public CDN URLs unchanged", () => {
    expect(
      normalizeStorefrontImageUrl("https://cdn.example.com/medusa/example.webp")
    ).toBe("https://cdn.example.com/medusa/example.webp")
  })
})

describe("shouldBypassNextImageOptimization", () => {
  it("bypasses optimization for local MinIO URLs", () => {
    expect(
      shouldBypassNextImageOptimization(
        "http://127.0.0.1:9100/medusa/example.webp"
      )
    ).toBe(true)

    expect(
      shouldBypassNextImageOptimization(
        "http://localhost:9100/medusa/example.webp"
      )
    ).toBe(true)
  })

  it("bypasses optimization for local Traefik localhost hosts", () => {
    expect(
      shouldBypassNextImageOptimization(
        "http://media.store.sparkco.localhost/medusa/example.webp"
      )
    ).toBe(true)
  })

  it("still bypasses optimization after rewriting legacy local MinIO URLs", () => {
    const originalBaseUrl = process.env.NEXT_PUBLIC_BASE_URL
    process.env.NEXT_PUBLIC_BASE_URL = "http://store.sparkco.localhost"

    expect(
      shouldBypassNextImageOptimization(
        "http://127.0.0.1:9100/medusa/example.webp"
      )
    ).toBe(true)

    process.env.NEXT_PUBLIC_BASE_URL = originalBaseUrl
  })

  it("keeps optimization enabled for public remote image hosts", () => {
    expect(
      shouldBypassNextImageOptimization(
        "https://cdn.example.com/medusa/example.webp"
      )
    ).toBe(false)
  })

  it("ignores invalid image URLs", () => {
    expect(shouldBypassNextImageOptimization("not-a-url")).toBe(false)
  })
})