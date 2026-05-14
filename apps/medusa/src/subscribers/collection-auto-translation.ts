import { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { Modules } from "@medusajs/framework/utils"
import {
  detectTranslationSourceLocale,
  ensureTranslationLocale,
  getMissingTranslationLocales,
  mergeTranslationFields,
  resolveAutoTranslationConfig,
  translateFieldsWithAi,
} from "../shared/product-auto-translation"

type CollectionLike = {
  id: string
  handle?: string | null
  title?: string | null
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

const COLLECTION_TRANSLATION_FIELD_KEYS = ["title"] as const

const pickCollectionReference = async (translationModule: any): Promise<string> => {
  try {
    const fields = await translationModule.getTranslatableFields()
    const keys = Array.isArray(fields)
      ? fields
      : typeof fields === "object" && fields
        ? Object.keys(fields)
        : []

    const preferred = keys.find((key) => key === "product_collection")
    if (preferred) {
      return preferred
    }

    const inferred = keys.find(
      (key) => key.toLowerCase().includes("product") && key.toLowerCase().includes("collection")
    )

    if (inferred) {
      return inferred
    }
  } catch {
    // Fallback below.
  }

  return "product_collection"
}

export default async function collectionAutoTranslationSubscriber({
  event,
  container,
}: SubscriberArgs<{ id: string }>) {
  const collectionId = event.data.id

  if (!collectionId) {
    return
  }

  const productModule = container.resolve(Modules.PRODUCT) as any
  const translationModule = container.resolve(Modules.TRANSLATION) as any

  const collections = (await productModule.listProductCollections({
    id: collectionId,
  })) as CollectionLike[]
  const collection = collections[0]

  if (!collection) {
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

  const reference = await pickCollectionReference(translationModule)
  const sourceLocale = detectTranslationSourceLocale({
    metadata: collection.metadata,
    fieldValues: [collection.title],
    availableLocales: config.targetLocales,
    fallbackLocale: config.defaultSourceLocale,
  })

  const existingTranslations = (await translationModule.listTranslations({
    reference,
    reference_id: collection.id,
  })) as TranslationLike[]

  const missingLocales = getMissingTranslationLocales({
    sourceLocale,
    targetLocales: config.targetLocales,
    existingTranslations,
    fieldKeys: COLLECTION_TRANSLATION_FIELD_KEYS,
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
      entity: collection as Record<string, unknown>,
      sourceLocale,
      targetLocale: localeCode,
      config,
      fieldKeys: COLLECTION_TRANSLATION_FIELD_KEYS,
      entityLabel: "product collection",
    })

    const merged = mergeTranslationFields({
      existing: existingTranslation,
      generated,
      fieldKeys: COLLECTION_TRANSLATION_FIELD_KEYS,
    })

    if (existingTranslation) {
      await translationModule.updateTranslations({
        id: existingTranslation.id,
        translations: {
          ...(existingTranslation.translations ?? {}),
          title: merged.title,
        },
      })
    } else {
      await translationModule.createTranslations({
        reference,
        reference_id: collection.id,
        locale_code: localeCode,
        translations: {
          title: merged.title,
        },
      })
    }
  }
}

export const config: SubscriberConfig = {
  event: ["product-collection.created", "product-collection.updated"],
  context: {
    subscriberId: "collection-auto-translation",
  },
}