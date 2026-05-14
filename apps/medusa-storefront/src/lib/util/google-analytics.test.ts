import { afterEach, describe, expect, it } from "vitest"

import {
  DEFAULT_GOOGLE_ANALYTICS_MEASUREMENT_ID,
  getGoogleAnalyticsBootstrapScript,
  getGoogleAnalyticsMeasurementId,
  getGoogleAnalyticsScriptUrl,
} from "./google-analytics"

const originalMeasurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID

describe("google analytics helpers", () => {
  afterEach(() => {
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = originalMeasurementId
  })

  it("defaults to the configured production measurement id", () => {
    delete process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID

    expect(getGoogleAnalyticsMeasurementId()).toBe(
      DEFAULT_GOOGLE_ANALYTICS_MEASUREMENT_ID
    )
  })

  it("prefers an explicit measurement id from the environment", () => {
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = " G-TEST123456 "

    expect(getGoogleAnalyticsMeasurementId()).toBe("G-TEST123456")
    expect(getGoogleAnalyticsScriptUrl()).toBe(
      "https://www.googletagmanager.com/gtag/js?id=G-TEST123456"
    )
  })

  it("embeds the measurement id into the bootstrap snippet", () => {
    const script = getGoogleAnalyticsBootstrapScript("G-S88QQGYQQE")

    expect(script).toContain("window.dataLayer = window.dataLayer || [];")
    expect(script).toContain("window.gtag = window.gtag || gtag;")
    expect(script).toContain("window.gtag('config', 'G-S88QQGYQQE');")
  })
})