import { describe, expect, it, vi, beforeEach } from "vitest"

const mocks = vi.hoisted(() => ({
  authLogin: vi.fn(),
  customerUpdate: vi.fn(),
  getAuthHeaders: vi.fn(),
  getCacheTag: vi.fn(),
  headers: vi.fn(),
  revalidateTag: vi.fn(),
  redirect: vi.fn(),
  setAuthToken: vi.fn(),
}))

vi.mock("@lib/config", () => ({
  sdk: {
    auth: {
      login: mocks.authLogin,
    },
    store: {
      customer: {
        update: mocks.customerUpdate,
      },
    },
  },
}))

vi.mock("./cookies", () => ({
  getAuthHeaders: mocks.getAuthHeaders,
  getCacheTag: mocks.getCacheTag,
  getCartId: vi.fn(),
  removeAuthToken: vi.fn(),
  removeCartId: vi.fn(),
  setAuthToken: mocks.setAuthToken,
}))

vi.mock("next/cache", () => ({
  revalidateTag: mocks.revalidateTag,
}))

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}))

vi.mock("next/headers", () => ({
  headers: mocks.headers,
}))

import * as customerModule from "./customer"

const { login, updateCustomer } = customerModule

describe("customer server action trusted-origin enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.authLogin.mockResolvedValue("token")
    mocks.getAuthHeaders.mockResolvedValue({ authorization: "Bearer token" })
    mocks.getCacheTag.mockResolvedValue("customers")
    mocks.customerUpdate.mockResolvedValue({ customer: { id: "cus_1" } })
    mocks.headers.mockResolvedValue(
      new Headers({
        origin: "https://store.example",
        "x-forwarded-host": "store.example",
        "x-forwarded-proto": "https",
      })
    )
  })

  it("rejects cross-origin requests before mutating customer data", async () => {
    const requestHeaders = new Headers({
      origin: "https://evil.example",
      "x-forwarded-host": "store.example",
      "x-forwarded-proto": "https",
    })

    mocks.headers.mockResolvedValue(requestHeaders)

    await expect(
      updateCustomer({ first_name: "Alice" } as any)
    ).rejects.toThrow("Cross-origin state-changing request rejected.")

    expect(mocks.getAuthHeaders).not.toHaveBeenCalled()
    expect(mocks.customerUpdate).not.toHaveBeenCalled()
    expect(mocks.revalidateTag).not.toHaveBeenCalled()
  })

  it("allows same-origin requests to continue into the customer mutation", async () => {
    const requestHeaders = new Headers({
      origin: "https://store.example",
      "x-forwarded-host": "store.example",
      "x-forwarded-proto": "https",
    })

    mocks.headers.mockResolvedValue(requestHeaders)

    await expect(
      updateCustomer({ first_name: "Alice" } as any)
    ).resolves.toEqual({ id: "cus_1" })

    expect(mocks.getAuthHeaders).toHaveBeenCalledTimes(1)
    expect(mocks.customerUpdate).toHaveBeenCalledWith(
      { first_name: "Alice" },
      {},
      { authorization: "Bearer token" }
    )
    expect(mocks.revalidateTag).toHaveBeenCalledWith("customers")
  })

  it("redirects to the localized account page after a successful login", async () => {
    const formData = new FormData()
    formData.set("country_code", "en")
    formData.set("email", "login@silkroad-tec.com")
    formData.set("password", "SilkroadTec!2026#")

    await login(null, formData)

    expect(mocks.authLogin).toHaveBeenCalledWith("customer", "emailpass", {
      email: "login@silkroad-tec.com",
      password: "SilkroadTec!2026#",
    })
    expect(mocks.setAuthToken).toHaveBeenCalledWith("token")
    expect(mocks.redirect).toHaveBeenCalledWith("/en/account")
  })
})