import { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import {
  detectTranslationSourceLocale,
  ensureTranslationLocale,
  getPopulatedTranslationFieldKeys,
  getMissingTranslationLocales,
  mergeTranslationFields,
  resolveAutoTranslationConfig,
  translateFieldsWithAi,
} from "../shared/product-auto-translation"

type CategoryLike = {
  id: string
  handle?: string | null
  name?: string | null
  description?: string | null
  metadata?: Record<string, unknown> | null
}

type LocaleLike = {
  code?: string | null
}

type TranslationLike = {
  id: string
  locale_code?: string | null
  translations?: Record<string, unknown> | null
}

type QueryGraphLike = {
  graph: (input: {
    entity: string
    fields: string[]
    filters?: Record<string, unknown>
  }) => Promise<{ data?: Array<Record<string, unknown>> }>
}

const CATEGORY_TRANSLATION_FIELD_KEYS = ["name", "description"] as const

const pickCategoryReference = async (translationModule: any): Promise<string> => {
  try {
    const fields = await translationModule.getTranslatableFields()
    const keys = Array.isArray(fields)
      ? fields
      : typeof fields === "object" && fields
        ? Object.keys(fields)
        : []

    const preferred = keys.find((key) => key === "product_category")
    if (preferred) {
      return preferred
    }

    const inferred = keys.find(
      (key) => key.toLowerCase().includes("product") && key.toLowerCase().includes("categor")
    )

    if (inferred) {
      return inferred
    }
  } catch {
    // Fallback below.
  }

  return "product_category"
}

export default async function categoryAutoTranslationSubscriber({
  event,
  container,
}: SubscriberArgs<{ id: string }>) {
  const categoryId = event.data.id

  if (!categoryId) {
    return
  }

  const translationModule = container.resolve(Modules.TRANSLATION) as any
  const query = container.resolve(ContainerRegistrationKeys.QUERY) as QueryGraphLike

  const { data } = await query.graph({
    entity: "product_category",
    fields: ["id", "handle", "name", "description", "metadata"],
    filters: { id: categoryId },
  })
  const category = (data?.[0] ?? null) as CategoryLike | null

  if (!category) {
    return
  }

  const locales = (await translationModule.listLocales({})) as LocaleLike[]
  const localeCodes = locales
    .map((locale) => locale.code?.trim().toLowerCase() ?? "")
    .filter(Boolean)

  const config = resolveAutoTranslationConfig(localeCodes)

  if (!config.enabled || !config.targetLocales.length) {
    return
  }

  const reference = await pickCategoryReference(translationModule)
  const sourceLocale = detectTranslationSourceLocale({
    metadata: category.metadata,
    fieldValues: [category.name, category.description],
    availableLocales: config.targetLocales,
    fallbackLocale: config.defaultSourceLocale,
  })
  const requiredFieldKeys = getPopulatedTranslationFieldKeys({
    entity: category as Record<string, unknown>,
    fieldKeys: CATEGORY_TRANSLATION_FIELD_KEYS,
  })

  const existingTranslations = (await translationModule.listTranslations({
    reference,
    reference_id: category.id,
  })) as TranslationLike[]

  const missingLocales = getMissingTranslationLocales({
    sourceLocale,
    targetLocales: config.targetLocales,
    existingTranslations,
    fieldKeys: CATEGORY_TRANSLATION_FIELD_KEYS,
    requiredFieldKeys,
  })

  for (const localeCode of missingLocales) {
    await ensureTranslationLocale({
      translationModule,
      existingLocales: locales,
      localeCode,
    })

    const existingTranslation = existingTranslations.find(
      (entry) => entry.locale_code?.trim().toLowerCase() === localeCode
    )

    const generated = await translateFieldsWithAi({
      entity: category as Record<string, unknown>,
      sourceLocale,
      targetLocale: localeCode,
      config,
      fieldKeys: CATEGORY_TRANSLATION_FIELD_KEYS,
      entityLabel: "product category",
    })

    const merged = mergeTranslationFields({
      existing: existingTranslation,
      generated,
      fieldKeys: CATEGORY_TRANSLATION_FIELD_KEYS,
    })

    if (existingTranslation) {
      await translationModule.updateTranslations({
        id: existingTranslation.id,
        translations: {
          ...(existingTranslation.translations ?? {}),
          name: merged.name,
          description: merged.description,
        },
      })
    } else {
      await translationModule.createTranslations({
        reference,
        reference_id: category.id,
        locale_code: localeCode,
        translations: {
          name: merged.name,
          description: merged.description,
        },
      })
    }
  }
}

export const config: SubscriberConfig = {
  event: ["product-category.created", "product-category.updated"],
  context: {
    subscriberId: "category-auto-translation",
  },
}