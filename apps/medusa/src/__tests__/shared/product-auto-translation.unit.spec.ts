import {
  buildProductTranslationSourceSignature,
  buildFallbackProductTranslation,
  detectProductSourceLocale,
  getMissingTranslationLocales,
  getPopulatedTranslationFieldKeys,
  getMissingProductTranslationLocales,
  isAutoProductTranslationEnabled,
  shouldSyncProductTranslation,
  mergeProductTranslationFields,
  resolveAvailableLocaleCode,
  resolveAutoTranslationConfig,
} from "../../shared/product-auto-translation"

describe("product auto translation helpers", () => {
  it("detects Arabic and Hebrew source content from the entered product text", () => {
    expect(
      detectProductSourceLocale({
        product: { id: "prod_1", title: "ايفون 14 برو" },
        availableLocales: ["en", "ar", "he"],
      })
    ).toBe("ar")

    expect(
      detectProductSourceLocale({
        product: { id: "prod_2", title: "אייפון 14 פרו" },
        availableLocales: ["en", "ar", "he"],
      })
    ).toBe("he")
  })

  it("uses the configured fallback locale for Latin product content", () => {
    expect(
      detectProductSourceLocale({
        product: { id: "prod_3", title: "iPhone 14 Pro Max" },
        availableLocales: ["en-US", "ar", "he"],
        fallbackLocale: "en",
      })
    ).toBe("en-US")
  })

  it("maps configured locale families to the existing translation-module locale code", () => {
    expect(
      resolveAvailableLocaleCode({
        requestedLocale: "en",
        availableLocales: ["en-US", "ar", "he"],
      })
    ).toBe("en-US")
  })

  it("only targets locales that do not already have content", () => {
    expect(
      getMissingProductTranslationLocales({
        sourceLocale: "en",
        targetLocales: ["en", "ar", "he"],
        existingTranslations: [
          {
            id: "tr_1",
            locale_code: "ar",
            translations: { title: "ايفون 14 برو" },
          },
        ],
      })
    ).toEqual(["he"])
  })

  it("preserves existing translated fields when filling a partial translation", () => {
    expect(
      mergeProductTranslationFields({
        existing: {
          id: "tr_2",
          locale_code: "ar",
          translations: { title: "ايفون 14 برو", subtitle: "", description: "" },
        },
        generated: {
          title: "عنوان آلي",
          subtitle: "عنوان فرعي آلي",
          description: "وصف آلي",
        },
      })
    ).toEqual({
      title: "ايفون 14 برو",
      subtitle: "عنوان فرعي آلي",
      description: "وصف آلي",
    })
  })

  it("re-syncs a translated locale when the source product text changes", () => {
    const originalSignature = buildProductTranslationSourceSignature({
      product: {
        id: "prod_5",
        title: "Gaming Laptop",
        subtitle: "RTX Edition",
        description: "Fast laptop",
      },
      sourceLocale: "en",
    })

    const updatedSignature = buildProductTranslationSourceSignature({
      product: {
        id: "prod_5",
        title: "Gaming Laptop Pro",
        subtitle: "RTX Edition",
        description: "Faster laptop",
      },
      sourceLocale: "en",
    })

    expect(
      shouldSyncProductTranslation({
        translation: {
          id: "tr_3",
          locale_code: "he",
          translations: {
            title: "לפטופ גיימינג",
            subtitle: "מהדורת RTX",
            description: "מחשב נייד מהיר",
            __auto_source_signature: originalSignature,
          },
        },
        sourceSignature: originalSignature,
        requiredFieldKeys: ["title", "subtitle", "description"],
      })
    ).toBe(false)

    expect(
      shouldSyncProductTranslation({
        translation: {
          id: "tr_3",
          locale_code: "he",
          translations: {
            title: "לפטופ גיימינג",
            subtitle: "מהדורת RTX",
            description: "מחשב נייד מהיר",
            __auto_source_signature: originalSignature,
          },
        },
        sourceSignature: updatedSignature,
        requiredFieldKeys: ["title", "subtitle", "description"],
      })
    ).toBe(true)
  })

  it("uses fallback copy when AI config is not present", () => {
    const originalAiKey = process.env.AI_TRANSLATION_API_KEY
    const originalOpenAiKey = process.env.OPENAI_API_KEY

    delete process.env.AI_TRANSLATION_API_KEY
    delete process.env.OPENAI_API_KEY

    try {
      const config = resolveAutoTranslationConfig(["en", "ar", "he"])

      expect(isAutoProductTranslationEnabled()).toBe(true)
      expect(config.ai.apiKey).toBeNull()
      expect(buildFallbackProductTranslation({
        id: "prod_4",
        title: "Gaming Laptop",
        subtitle: "RTX Edition",
        description: "Fast laptop",
      })).toEqual({
        title: "Gaming Laptop",
        subtitle: "RTX Edition",
        description: "Fast laptop",
      })
    } finally {
      if (originalAiKey) {
        process.env.AI_TRANSLATION_API_KEY = originalAiKey
      } else {
        delete process.env.AI_TRANSLATION_API_KEY
      }

      if (originalOpenAiKey) {
        process.env.OPENAI_API_KEY = originalOpenAiKey
      } else {
        delete process.env.OPENAI_API_KEY
      }
    }
  })

  it("marks a locale as incomplete when a required translated field is still blank", () => {
    const fieldKeys = getPopulatedTranslationFieldKeys({
      entity: {
        name: "Printers",
        description: "Find reliable printers for home and office use.",
      },
      fieldKeys: ["name", "description"] as const,
    })

    expect(
      getMissingTranslationLocales({
        sourceLocale: "en",
        targetLocales: ["en", "ar", "he"],
        existingTranslations: [
          {
            id: "tr_cat_1",
            locale_code: "ar",
            translations: { name: "", description: "طابعات موثوقة" },
          },
        ],
        fieldKeys: ["name", "description"],
        requiredFieldKeys: fieldKeys,
      })
    ).toEqual(["ar", "he"])
  })
})