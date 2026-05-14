import { describe, expect, it } from "vitest"

import { getLocalePrefixedPath } from "./proxy-paths"

describe("proxy path helpers", () => {
  it("returns null for country-code and regular paths", () => {
    expect(getLocalePrefixedPath("/il/account")).toBeNull()
    expect(getLocalePrefixedPath("/account")).toBeNull()
  })

  it("extracts supported locale-prefixed paths", () => {
    expect(getLocalePrefixedPath("/en/account")).toEqual({
      locale: "en",
      pathname: "/account",
    })
    expect(getLocalePrefixedPath("/AR/products/iphone")).toEqual({
      locale: "ar",
      pathname: "/products/iphone",
    })
  })

  it("normalizes locale-only paths to the storefront root", () => {
    expect(getLocalePrefixedPath("/he")).toEqual({
      locale: "he",
      pathname: "/",
    })
  })
})