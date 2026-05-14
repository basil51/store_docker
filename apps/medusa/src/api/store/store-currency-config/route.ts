import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"

type VariantCombinationEntry = {
  title: string
  summary?: string
  badge?: string
  is_default?: true
  option_values: Record<string, string>
}

type VariantCombinationDefaultsByType = Record<string, VariantCombinationEntry[]>
type WhatsAppTemplateLocale = "en" | "ar" | "he"
type LocalizedWhatsAppTemplates = Record<WhatsAppTemplateLocale, string>
type StockMode = "track_visible" | "track_hidden" | "no_stock"
type CurrencyEntry = {
  code: string
  label: string
  symbol: string
  rate: number
  enabled: boolean
}

type FxApiResponse = {
  base?: string
  rates?: Record<string, number>
}

const FX_API_BASE_URL = "https://fxapi.app/api"

const DEFAULT_CURRENCIES: CurrencyEntry[] = [
  { code: "ILS", label: "₪ ILS", symbol: "₪", rate: 1,    enabled: true },
  { code: "USD", label: "$ USD", symbol: "$", rate: 0.27,  enabled: true },
  { code: "EUR", label: "€ EUR", symbol: "€", rate: 0.25,  enabled: true },
  { code: "GBP", label: "£ GBP", symbol: "£", rate: 0.21,  enabled: false },
  { code: "JOD", label: "JD JOD", symbol: "JD", rate: 0.19, enabled: false },
]

const DEFAULT_WHATSAPP_TEMPLATES: LocalizedWhatsAppTemplates = {
  en: "Hello! I'd like to order:\n{{items}}\nTotal: {{total}}",
  ar: "مرحباً! أود طلب:\n{{items}}\nالإجمالي: {{total}}",
  he: "שלום! אני רוצה להזמין:\n{{items}}\nסה״כ: {{total}}",
}

const DEFAULT_CONTACT_EMAIL = "info@sparkco.vip"

const STOCK_MODES: StockMode[] = ["track_visible", "track_hidden", "no_stock"]

const normalizeStockMode = (value: unknown): StockMode => {
  return typeof value === "string" && STOCK_MODES.includes(value as StockMode)
    ? (value as StockMode)
    : "track_visible"
}

const cleanWhatsAppTemplate = (value: unknown) => {
  return typeof value === "string" && value.trim() ? value.trim() : undefined
}

const normalizeContactEmail = (value: unknown) => {
  return typeof value === "string" && value.trim()
    ? value.trim()
    : DEFAULT_CONTACT_EMAIL
}

const normalizeCurrencyEntry = (
  value: unknown,
  index: number
): CurrencyEntry | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null
  }

  const entry = value as Partial<CurrencyEntry>
  const fallback = DEFAULT_CURRENCIES[index] ?? DEFAULT_CURRENCIES[0]
  const code = typeof entry.code === "string" && entry.code.trim()
    ? entry.code.trim().toUpperCase()
    : fallback.code
  const label = typeof entry.label === "string" && entry.label.trim()
    ? entry.label.trim()
    : fallback.label
  const symbol = typeof entry.symbol === "string" && entry.symbol.trim()
    ? entry.symbol.trim()
    : fallback.symbol
  const rate = typeof entry.rate === "number" && Number.isFinite(entry.rate) && entry.rate > 0
    ? entry.rate
    : fallback.rate

  return {
    code,
    label,
    symbol,
    rate,
    enabled: entry.enabled !== false,
  }
}

const normalizeCurrencies = (value: unknown): CurrencyEntry[] => {
  if (!Array.isArray(value) || !value.length) {
    return DEFAULT_CURRENCIES
  }

  const entries = value
    .map((entry, index) => normalizeCurrencyEntry(entry, index))
    .filter((entry): entry is CurrencyEntry => entry !== null)

  return entries.length ? entries : DEFAULT_CURRENCIES
}

const getLiveCurrencyRates = async (
  baseCurrency: string
): Promise<Map<string, number> | null> => {
  try {
    const response = await fetch(
      `${FX_API_BASE_URL}/${encodeURIComponent(baseCurrency.toLowerCase())}.json`,
      {
        headers: {
          accept: "application/json",
        },
        signal: AbortSignal.timeout(3000),
      }
    )

    if (!response.ok) {
      return null
    }

    const data = (await response.json()) as FxApiResponse

    if (!data?.rates || typeof data.rates !== "object") {
      return null
    }

    const rates = new Map<string, number>()

    rates.set(baseCurrency, 1)

    for (const [code, rate] of Object.entries(data.rates)) {
      if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
        continue
      }

      rates.set(code.trim().toUpperCase(), rate)
    }

    return rates
  } catch {
    return null
  }
}

const mergeLiveRates = async (
  baseCurrency: string,
  currencies: CurrencyEntry[]
): Promise<CurrencyEntry[]> => {
  const liveRates = await getLiveCurrencyRates(baseCurrency)

  if (!liveRates) {
    return currencies
  }

  return currencies.map((currency) => ({
    ...currency,
    rate: liveRates.get(currency.code) ?? currency.rate,
  }))
}

const normalizeWhatsAppTemplates = (
  value: unknown,
  legacyTemplate?: unknown
): LocalizedWhatsAppTemplates => {
  const templates =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Partial<Record<WhatsAppTemplateLocale, unknown>>)
      : {}

  const englishTemplate =
    cleanWhatsAppTemplate(templates.en) ??
    cleanWhatsAppTemplate(legacyTemplate) ??
    DEFAULT_WHATSAPP_TEMPLATES.en

  return {
    en: englishTemplate,
    ar: cleanWhatsAppTemplate(templates.ar) ?? DEFAULT_WHATSAPP_TEMPLATES.ar,
    he: cleanWhatsAppTemplate(templates.he) ?? DEFAULT_WHATSAPP_TEMPLATES.he,
  }
}

const normalizeVariantCombinationDefaultsByType = (
  value: unknown
): VariantCombinationDefaultsByType => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {}
  }

  return Object.entries(value as Record<string, unknown>).reduce<
    VariantCombinationDefaultsByType
  >((acc, [type, combinations]) => {
    const normalizedType = type.trim()

    if (!normalizedType || !Array.isArray(combinations)) {
      return acc
    }

    const normalizedCombinations = combinations
      .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === "object")
      .map((entry) => {
        const title = typeof entry.title === "string" ? entry.title.trim() : ""
        const summary =
          typeof entry.summary === "string" && entry.summary.trim()
            ? entry.summary.trim()
            : undefined
        const badge =
          typeof entry.badge === "string" && entry.badge.trim()
            ? entry.badge.trim()
            : undefined
        const optionValues = Object.entries(
          (entry.option_values as Record<string, unknown> | undefined) ?? {}
        ).reduce<Record<string, string>>((optionAcc, [key, currentValue]) => {
          if (typeof currentValue !== "string") {
            return optionAcc
          }

          const normalizedKey = key.trim()
          const normalizedValue = currentValue.trim()

          if (normalizedKey && normalizedValue) {
            optionAcc[normalizedKey] = normalizedValue
          }

          return optionAcc
        }, {})

        if (!title || !Object.keys(optionValues).length) {
          return null
        }

        return {
          title,
          ...(summary ? { summary } : {}),
          ...(badge ? { badge } : {}),
          ...(entry.is_default === true ? { is_default: true } : {}),
          option_values: optionValues,
        } satisfies VariantCombinationEntry
      })
      .filter((entry): entry is NonNullable<typeof entry> => !!entry)

    let didAssignDefault = false

    const combinationsWithSingleDefault = normalizedCombinations.map((entry) => {
      if (!entry.is_default) {
        return entry
      }

      if (!didAssignDefault) {
        didAssignDefault = true
        return entry
      }

      return {
        ...entry,
        is_default: undefined,
      }
    })

    if (combinationsWithSingleDefault.length) {
      acc[normalizedType] = combinationsWithSingleDefault
    }

    return acc
  }, {})
}

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  try {
    const storeModule = req.scope.resolve(Modules.STORE)
    const [store] = await storeModule.listStores({})

    const meta = (store?.metadata ?? {}) as Record<string, unknown>

    const base_currency = typeof meta.cart_base_currency === "string"
      ? meta.cart_base_currency.trim().toUpperCase()
      : "ILS"

    const currencies = await mergeLiveRates(
      base_currency,
      normalizeCurrencies(meta.cart_currencies)
    )

    const cart_mode =
      meta.cart_mode === "standard" ||
      meta.cart_mode === "whatsapp" ||
      meta.cart_mode === "both"
        ? meta.cart_mode
        : "standard"

    const whatsapp_number =
      typeof meta.whatsapp_number === "string" ? meta.whatsapp_number : ""

    const whatsapp_templates = normalizeWhatsAppTemplates(
      meta.whatsapp_templates,
      meta.whatsapp_template
    )
    const whatsapp_template = whatsapp_templates.en
    const contact_email = normalizeContactEmail(meta.contact_email)

    const free_shipping_threshold =
      typeof meta.free_shipping_threshold === "number"
        ? meta.free_shipping_threshold
        : null
    const variant_combination_defaults_by_type =
      normalizeVariantCombinationDefaultsByType(
        meta.variant_combination_defaults_by_type
      )
    const default_stock_mode = normalizeStockMode(meta.default_stock_mode)
    const store_name = typeof store?.name === "string" ? store.name : ""

    res.json({
      store_name,
      base_currency,
      currencies,
      cart_mode,
      whatsapp_number,
      whatsapp_template,
      whatsapp_templates,
      contact_email,
      free_shipping_threshold,
      default_stock_mode,
      variant_combination_defaults_by_type,
    })
  } catch {
    res.json({
      store_name: "",
      base_currency: "ILS",
      currencies: DEFAULT_CURRENCIES,
      cart_mode: "standard",
      whatsapp_number: "",
      whatsapp_template: DEFAULT_WHATSAPP_TEMPLATES.en,
      whatsapp_templates: DEFAULT_WHATSAPP_TEMPLATES,
      contact_email: DEFAULT_CONTACT_EMAIL,
      free_shipping_threshold: null,
      default_stock_mode: "track_visible",
      variant_combination_defaults_by_type: {},
    })
  }
}
