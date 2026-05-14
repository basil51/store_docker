export const DEFAULT_GOOGLE_ANALYTICS_MEASUREMENT_ID = "G-S88QQGYQQE"

export const getGoogleAnalyticsMeasurementId = () => {
  const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim()

  return measurementId || DEFAULT_GOOGLE_ANALYTICS_MEASUREMENT_ID
}

export const getGoogleAnalyticsScriptUrl = (
  measurementId = getGoogleAnalyticsMeasurementId()
) => {
  return `https://www.googletagmanager.com/gtag/js?id=${measurementId}`
}

export const getGoogleAnalyticsBootstrapScript = (
  measurementId = getGoogleAnalyticsMeasurementId()
) => {
  return [
    "window.dataLayer = window.dataLayer || [];",
    "function gtag(){window.dataLayer.push(arguments);}",
    "window.gtag = window.gtag || gtag;",
    "window.gtag('js', new Date());",
    `window.gtag('config', '${measurementId}');`,
  ].join("\n")
}