import { Modules } from "@medusajs/framework/utils"

import { GET } from "../route"

const originalFetch = global.fetch

const createRes = () => {
  const res: any = {
    json: jest.fn(() => res),
  }

  return res
}

const createReq = (metadata?: Record<string, unknown>) => {
  const storeModule = {
    listStores: jest.fn().mockResolvedValue([
      {
        name: "SparkCo",
        metadata,
      },
    ]),
  }

  const req: any = {
    scope: {
      resolve: jest.fn((key: string) => {
        if (key === Modules.STORE) {
          return storeModule
        }

        throw new Error(`Unexpected key: ${key}`)
      }),
    },
  }

  return { req, storeModule }
}

describe("GET /store/store-currency-config", () => {
  afterEach(() => {
    if (originalFetch) {
      global.fetch = originalFetch
      return
    }

    delete (global as typeof globalThis & { fetch?: typeof fetch }).fetch
  })

  it("returns the configured contact email when store metadata provides one", async () => {
    const { req } = createReq({
      contact_email: " support@sparkco.vip ",
    })
    const res = createRes()

    await GET(req, res)

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        store_name: "SparkCo",
        contact_email: "support@sparkco.vip",
      })
    )
  })

  it("falls back to the default contact email when metadata is missing", async () => {
    const { req } = createReq()
    const res = createRes()

    await GET(req, res)

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        contact_email: "info@sparkco.vip",
      })
    )
  })

  it("refreshes configured currency rates from fxapi using the base currency", async () => {
    const { req } = createReq({
      cart_base_currency: "ILS",
      cart_currencies: [
        { code: "ILS", label: "₪ ILS", symbol: "₪", rate: 1, enabled: true },
        { code: "USD", label: "$ USD", symbol: "$", rate: 0.27, enabled: true },
      ],
    })
    const res = createRes()

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        base: "ILS",
        rates: {
          USD: 0.2815,
        },
      }),
    } as unknown as Response)

    await GET(req, res)

    expect(global.fetch).toHaveBeenCalledWith(
      "https://fxapi.app/api/ils.json",
      expect.objectContaining({
        headers: {
          accept: "application/json",
        },
      })
    )

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        base_currency: "ILS",
        currencies: expect.arrayContaining([
          expect.objectContaining({ code: "ILS", rate: 1 }),
          expect.objectContaining({ code: "USD", rate: 0.2815 }),
        ]),
      })
    )
  })

  it("falls back to configured currency rates when fxapi is unavailable", async () => {
    const { req } = createReq({
      cart_base_currency: "ILS",
      cart_currencies: [
        { code: "ILS", label: "₪ ILS", symbol: "₪", rate: 1, enabled: true },
        { code: "USD", label: "$ USD", symbol: "$", rate: 0.29, enabled: true },
      ],
    })
    const res = createRes()

    global.fetch = jest.fn().mockRejectedValue(new Error("network error"))

    await GET(req, res)

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        currencies: expect.arrayContaining([
          expect.objectContaining({ code: "USD", rate: 0.29 }),
        ]),
      })
    )
  })
})