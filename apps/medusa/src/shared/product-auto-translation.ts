type ProductTranslationFields = {
  title: string
  subtitle: string
  description: string
}

const PRODUCT_AUTO_TRANSLATION_SOURCE_SIGNATURE_KEY = "__auto_source_signature"
const PRODUCT_AUTO_TRANSLATION_SOURCE_LOCALE_KEY = "__auto_source_locale"

export type AutoTranslationConfig = {
  enabled: boolean
  defaultSourceLocale: string
  targetLocales: string[]
  ai: {
    apiKey: string | null
    baseUrl: string
    model: string | null
  }
}

type ProductLike = {
  id: string
  title?: string | null
  subtitle?: string | null
  description?: string | null
  metadata?: Record<string, unknown> | null
}

type TranslationLike = {
  id: string
  locale_code?: string | null
  translations?: Record<string, unknown> | null
}

const DEFAULT_SOURCE_LOCALE = "en"
const DEFAULT_AI_BASE_URL = "https://api.openai.com/v1"
const PRODUCT_TRANSLATION_FIELD_KEYS = ["title", "subtitle", "description"] as const

const normalizeText = (value: unknown) =>
  typeof value === "string" ? value.trim() : ""

const normalizeLocaleCode = (value: unknown) =>
  typeof value === "string" ? value.trim().toLowerCase() : ""

const getLocaleFamily = (value: unknown) => normalizeLocaleCode(value).split("-")[0] || ""

const hasArabicScript = (value: string) => /[\u0600-\u06FF]/.test(value)

const hasHebrewScript = (value: string) => /[\u0590-\u05FF]/.test(value)

const localeLabel = (locale: string) => {
  switch (locale) {
    case "ar":
      return "Arabic"
    case "he":
      return "Hebrew"
    case "en":
      return "English"
    default:
      return locale
  }
}

export const isAutoProductTranslationEnabled = (
  rawValue = process.env.AUTO_PRODUCT_TRANSLATIONS
) => normalizeText(rawValue).toLowerCase() !== "false"

export const resolveAvailableLocaleCode = ({
  requestedLocale,
  availableLocales,
}: {
  requestedLocale: string
  availableLocales: string[]
}) => {
  const normalizedRequested = normalizeLocaleCode(requestedLocale)

  if (!normalizedRequested) {
    return ""
  }

  const exact = availableLocales.find(
    (locale) => normalizeLocaleCode(locale) === normalizedRequested
  )

  if (exact) {
    return exact
  }

  const family = getLocaleFamily(normalizedRequested)

  return (
    availableLocales.find((locale) => getLocaleFamily(locale) === family) ||
    normalizedRequested
  )
}

export const buildFallbackTranslationFields = <FieldKey extends string>({
  entity,
  fieldKeys,
}: {
  entity: Record<string, unknown>
  fieldKeys: readonly FieldKey[]
}): Record<FieldKey, string> => {
  return Object.fromEntries(
    fieldKeys.map((fieldKey) => [fieldKey, normalizeText(entity[fieldKey])])
  ) as Record<FieldKey, string>
}

export const getPopulatedTranslationFieldKeys = <FieldKey extends string>({
  entity,
  fieldKeys,
}: {
  entity: Record<string, unknown>
  fieldKeys: readonly FieldKey[]
}): FieldKey[] => {
  return fieldKeys.filter((fieldKey) => Boolean(normalizeText(entity[fieldKey])))
}

export const detectTranslationSourceLocale = ({
  metadata,
  fieldValues,
  availableLocales,
  fallbackLocale = DEFAULT_SOURCE_LOCALE,
}: {
  metadata?: Record<string, unknown> | null
  fieldValues: Array<unknown>
  availableLocales: string[]
  fallbackLocale?: string
}) => {
  const resolvedLocales = availableLocales.map((locale) => locale.trim()).filter(Boolean)
  const normalizedLocales = resolvedLocales.map(normalizeLocaleCode)
  const metadataLocale = normalizeLocaleCode(metadata?.translation_source_locale)

  if (metadataLocale && normalizedLocales.includes(metadataLocale)) {
    return resolvedLocales[normalizedLocales.indexOf(metadataLocale)]
  }

  const combined = fieldValues.map(normalizeText).filter(Boolean).join(" ")

  if (
    combined &&
    normalizedLocales.some((locale) => getLocaleFamily(locale) === "ar") &&
    hasArabicScript(combined)
  ) {
    return resolveAvailableLocaleCode({ requestedLocale: "ar", availableLocales: resolvedLocales })
  }

  if (
    combined &&
    normalizedLocales.some((locale) => getLocaleFamily(locale) === "he") &&
    hasHebrewScript(combined)
  ) {
    return resolveAvailableLocaleCode({ requestedLocale: "he", availableLocales: resolvedLocales })
  }

  if (
    normalizedLocales.some(
      (locale) => getLocaleFamily(locale) === getLocaleFamily(fallbackLocale)
    )
  ) {
    return resolveAvailableLocaleCode({
      requestedLocale: fallbackLocale,
      availableLocales: resolvedLocales,
    })
  }

  return resolvedLocales[0] ?? DEFAULT_SOURCE_LOCALE
}

export const ensureTranslationLocale = async ({
  translationModule,
  existingLocales,
  localeCode,
}: {
  translationModule: any
  existingLocales: Array<{ code?: string | null }>
  localeCode: string
}) => {
  const requestedCode = normalizeLocaleCode(localeCode)
  const requestedFamily = getLocaleFamily(localeCode)

  if (
    !requestedCode ||
    existingLocales.some((locale) => normalizeLocaleCode(locale.code) === requestedCode) ||
    existingLocales.some((locale) => getLocaleFamily(locale.code) === requestedFamily)
  ) {
    return
  }

  const created = await translationModule.createLocales({
    code: localeCode,
    name: localeCode,
  })

  if (Array.isArray(created)) {
    existingLocales.push(...created)
  } else if (created) {
    existingLocales.push(created)
  }
}

export const buildFallbackProductTranslation = (
  product: ProductLike
): ProductTranslationFields =>
  buildFallbackTranslationFields({
    entity: product as Record<string, unknown>,
    fieldKeys: PRODUCT_TRANSLATION_FIELD_KEYS,
  })

export const translationHasContent = (
  translation?: TranslationLike | null
): boolean =>
  translationHasFieldContent({
    translation,
    fieldKeys: PRODUCT_TRANSLATION_FIELD_KEYS,
  })

export const translationHasFieldContent = <FieldKey extends string>({
  translation,
  fieldKeys,
  mode = "any",
}: {
  translation?: TranslationLike | null
  fieldKeys: readonly FieldKey[]
  mode?: "any" | "all"
}): boolean => {
  const translations = translation?.translations ?? {}

  if (!fieldKeys.length) {
    return false
  }

  const checks = fieldKeys.map((fieldKey) => Boolean(normalizeText(translations[fieldKey])))

  return mode === "all" ? checks.every(Boolean) : checks.some(Boolean)
}

export const detectProductSourceLocale = ({
  product,
  availableLocales,
  fallbackLocale = DEFAULT_SOURCE_LOCALE,
}: {
  product: ProductLike
  availableLocales: string[]
  fallbackLocale?: string
}) =>
  detectTranslationSourceLocale({
    metadata: product.metadata,
    fieldValues: [product.title, product.subtitle, product.description],
    availableLocales,
    fallbackLocale,
  })

export const resolveAutoTranslationConfig = (
  localeCodesFromModule: string[]
): AutoTranslationConfig => {
  const availableLocales = [...new Set(localeCodesFromModule.map((locale) => locale.trim()).filter(Boolean))]
  const configuredLocales = normalizeText(
    process.env.AUTO_PRODUCT_TRANSLATION_TARGET_LOCALES
  )
    .split(",")
    .map(normalizeLocaleCode)
    .filter(Boolean)

  return {
    enabled: isAutoProductTranslationEnabled(),
    defaultSourceLocale: resolveAvailableLocaleCode({
      requestedLocale:
        normalizeLocaleCode(process.env.AUTO_PRODUCT_TRANSLATION_SOURCE_LOCALE) ||
        DEFAULT_SOURCE_LOCALE,
      availableLocales,
    }),
    targetLocales: [
      ...new Set(
        (configuredLocales.length ? configuredLocales : availableLocales).map((locale) =>
          resolveAvailableLocaleCode({
            requestedLocale: locale,
            availableLocales,
          })
        )
      ),
    ].filter(Boolean),
    ai: {
      apiKey:
        normalizeText(process.env.AI_TRANSLATION_API_KEY) ||
        normalizeText(process.env.OPENAI_API_KEY) ||
        null,
      baseUrl:
        normalizeText(process.env.AI_TRANSLATION_BASE_URL) ||
        DEFAULT_AI_BASE_URL,
      model: normalizeText(process.env.AI_TRANSLATION_MODEL) || null,
    },
  }
}

export const pickProductReference = async (translationModule: any): Promise<string> => {
  try {
    const fields = await translationModule.getTranslatableFields()
    const keys = Array.isArray(fields)
      ? fields
      : typeof fields === "object" && fields
        ? Object.keys(fields)
        : []

    const preferred = keys.find((key) => key === "product")

    if (preferred) {
      return preferred
    }

    const inferred = keys.find((key) => {
      const normalized = key.toLowerCase()

      return (
        normalized.includes("product") &&
        !normalized.includes("categor") &&
        !normalized.includes("collection") &&
        !normalized.includes("variant")
      )
    })

    if (inferred) {
      return inferred
    }
  } catch {
    // Fallback below.
  }

  return "product"
}

export const getMissingProductTranslationLocales = ({
  sourceLocale,
  targetLocales,
  existingTranslations,
  requiredFieldKeys,
}: {
  sourceLocale: string
  targetLocales: string[]
  existingTranslations: TranslationLike[]
  requiredFieldKeys?: readonly string[]
}) => {
  return getMissingTranslationLocales({
    sourceLocale,
    targetLocales,
    existingTranslations,
    requiredFieldKeys,
  })
}

export const buildProductTranslationSourceSignature = ({
  product,
  sourceLocale,
}: {
  product: ProductLike
  sourceLocale: string
}) =>
  JSON.stringify({
    sourceLocale: normalizeLocaleCode(sourceLocale),
    fields: buildFallbackProductTranslation(product),
  })

export const shouldSyncProductTranslation = ({
  translation,
  sourceSignature,
  requiredFieldKeys,
}: {
  translation?: TranslationLike | null
  sourceSignature: string
  requiredFieldKeys?: readonly string[]
}) => {
  const fieldKeys = requiredFieldKeys?.length
    ? requiredFieldKeys
    : PRODUCT_TRANSLATION_FIELD_KEYS

  if (
    !translationHasFieldContent({
      translation,
      fieldKeys,
      mode: requiredFieldKeys?.length ? "all" : "any",
    })
  ) {
    return true
  }

  return (
    normalizeText(translation?.translations?.[PRODUCT_AUTO_TRANSLATION_SOURCE_SIGNATURE_KEY]) !==
    normalizeText(sourceSignature)
  )
}

export const buildProductTranslationUpdate = ({
  existing,
  generated,
  sourceLocale,
  sourceSignature,
}: {
  existing?: TranslationLike | null
  generated: ProductTranslationFields
  sourceLocale: string
  sourceSignature: string
}) => ({
  ...(existing?.translations ?? {}),
  title: generated.title,
  subtitle: generated.subtitle,
  description: generated.description,
  [PRODUCT_AUTO_TRANSLATION_SOURCE_SIGNATURE_KEY]: sourceSignature,
  [PRODUCT_AUTO_TRANSLATION_SOURCE_LOCALE_KEY]: normalizeLocaleCode(sourceLocale),
})

export const getMissingTranslationLocales = ({
  sourceLocale,
  targetLocales,
  existingTranslations,
  fieldKeys = PRODUCT_TRANSLATION_FIELD_KEYS,
  requiredFieldKeys,
}: {
  sourceLocale: string
  targetLocales: string[]
  existingTranslations: TranslationLike[]
  fieldKeys?: readonly string[]
  requiredFieldKeys?: readonly string[]
}) => {
  const byLocale = new Map(
    existingTranslations
      .map((entry) => [normalizeLocaleCode(entry.locale_code), entry] as const)
      .filter(([locale]) => Boolean(locale))
  )

  const sourceLocaleFamily = getLocaleFamily(sourceLocale)
  const completenessFieldKeys = requiredFieldKeys?.length ? requiredFieldKeys : fieldKeys
  const completenessMode = requiredFieldKeys?.length ? "all" : "any"

  return targetLocales.filter((locale) => {
    const normalizedLocale = normalizeLocaleCode(locale)
    const localeFamily = getLocaleFamily(locale)

    if (
      !normalizedLocale ||
      normalizedLocale === normalizeLocaleCode(sourceLocale) ||
      localeFamily === sourceLocaleFamily
    ) {
      return false
    }

    const existing =
      byLocale.get(normalizedLocale) ||
      Array.from(byLocale.entries()).find(
        ([existingLocale]) => getLocaleFamily(existingLocale) === localeFamily
      )?.[1]

    return !translationHasFieldContent({
      translation: existing,
      fieldKeys: completenessFieldKeys,
      mode: completenessMode,
    })
  })
}

export const mergeProductTranslationFields = ({
  existing,
  generated,
}: {
  existing?: TranslationLike | null
  generated: ProductTranslationFields
}): ProductTranslationFields =>
  mergeTranslationFields({
    existing,
    generated,
    fieldKeys: PRODUCT_TRANSLATION_FIELD_KEYS,
  })

export const mergeTranslationFields = <FieldKey extends string>({
  existing,
  generated,
  fieldKeys,
}: {
  existing?: TranslationLike | null
  generated: Record<FieldKey, string>
  fieldKeys: readonly FieldKey[]
}): Record<FieldKey, string> => {
  const current = existing?.translations ?? {}

  return Object.fromEntries(
    fieldKeys.map((fieldKey) => [fieldKey, normalizeText(current[fieldKey]) || generated[fieldKey]])
  ) as Record<FieldKey, string>
}

const parseAiJsonContent = (value: string): Record<string, unknown> | null => {
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>
    return typeof parsed === "object" && parsed ? parsed : null
  } catch {
    const jsonStart = value.indexOf("{")
    const jsonEnd = value.lastIndexOf("}")

    if (jsonStart >= 0 && jsonEnd > jsonStart) {
      try {
        return JSON.parse(value.slice(jsonStart, jsonEnd + 1)) as Partial<ProductTranslationFields>
      } catch {
        return null
      }
    }

    return null
  }
}

export const translateProductFieldsWithAi = async ({
  product,
  sourceLocale,
  targetLocale,
  config,
}: {
  product: ProductLike
  sourceLocale: string
  targetLocale: string
  config: AutoTranslationConfig
}): Promise<ProductTranslationFields> => {
  return translateFieldsWithAi({
    entity: product as Record<string, unknown>,
    sourceLocale,
    targetLocale,
    config,
    fieldKeys: PRODUCT_TRANSLATION_FIELD_KEYS,
    entityLabel: "product",
  })
}

export const translateFieldsWithAi = async <FieldKey extends string>({
  entity,
  sourceLocale,
  targetLocale,
  config,
  fieldKeys,
  entityLabel,
}: {
  entity: Record<string, unknown>
  sourceLocale: string
  targetLocale: string
  config: AutoTranslationConfig
  fieldKeys: readonly FieldKey[]
  entityLabel: string
}): Promise<Record<FieldKey, string>> => {
  const fallback = buildFallbackTranslationFields({
    entity,
    fieldKeys,
  })
  const fieldKeyList = fieldKeys.join(", ")

  if (!config.ai.apiKey || !config.ai.model || sourceLocale === targetLocale) {
    return fallback
  }

  const endpoint = `${config.ai.baseUrl.replace(/\/$/, "")}/chat/completions`

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.ai.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: config.ai.model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `You translate ecommerce ${entityLabel} content. Return only valid JSON with exactly these keys: ${fieldKeyList}. Preserve model numbers, brand names, and technical units. If a source field is empty, return an empty string for that field.`,
          },
          {
            role: "user",
            content: JSON.stringify({
              source_locale: sourceLocale,
              target_locale: targetLocale,
              source_locale_label: localeLabel(sourceLocale),
              target_locale_label: localeLabel(targetLocale),
              entity: entityLabel,
              required_keys: fieldKeys,
              fields: fallback,
            }),
          },
        ],
      }),
    })

    if (!response.ok) {
      return fallback
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>
    }
    const content = json.choices?.[0]?.message?.content

    if (!content) {
      return fallback
    }

    const parsed = parseAiJsonContent(content)

    if (!parsed) {
      return fallback
    }

    return Object.fromEntries(
      fieldKeys.map((fieldKey) => [fieldKey, normalizeText(parsed[fieldKey]) || fallback[fieldKey]])
    ) as Record<FieldKey, string>
  } catch {
    return fallback
  }
}