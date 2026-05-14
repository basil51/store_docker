const SUPPORTED_SEO_LOCALES = new Set(["en", "ar", "he"])

export type ProxyPathLocale = "en" | "ar" | "he"

export const getLocalePrefixedPath = (pathname: string) => {
  const [empty, firstSegment, ...rest] = pathname.split("/")

  if (empty !== "") {
    return null
  }

  const locale = firstSegment?.toLowerCase()

  if (!locale || !SUPPORTED_SEO_LOCALES.has(locale)) {
    return null
  }

  const nextPath = rest.join("/")

  return {
    locale: locale as ProxyPathLocale,
    pathname: nextPath ? `/${nextPath}` : "/",
  }
}