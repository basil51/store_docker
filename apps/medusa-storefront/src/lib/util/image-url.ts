const LOCAL_IMAGE_HOSTS = new Set(["127.0.0.1", "localhost"])

const getLocalMediaOrigin = () => {
  const rawBaseUrl = process.env.NEXT_PUBLIC_BASE_URL

  if (!rawBaseUrl) {
    return null
  }

  try {
    const baseUrl = new URL(rawBaseUrl)

    if (
      LOCAL_IMAGE_HOSTS.has(baseUrl.hostname) ||
      !baseUrl.hostname.endsWith(".localhost")
    ) {
      return null
    }

    return `${baseUrl.protocol}//media.${baseUrl.hostname}`
  } catch {
    return null
  }
}

export const normalizeStorefrontImageUrl = (imageUrl?: string | null) => {
  if (!imageUrl) {
    return imageUrl ?? null
  }

  try {
    const url = new URL(imageUrl)
    const localMediaOrigin = getLocalMediaOrigin()

    if (
      localMediaOrigin &&
      LOCAL_IMAGE_HOSTS.has(url.hostname) &&
      url.port === "9100" &&
      url.pathname.startsWith("/medusa/")
    ) {
      return `${localMediaOrigin}${url.pathname}${url.search}${url.hash}`
    }

    return url.toString()
  } catch {
    return imageUrl
  }
}

export const shouldBypassNextImageOptimization = (
  imageUrl?: string | null
) => {
  const normalizedImageUrl = normalizeStorefrontImageUrl(imageUrl)

  if (!normalizedImageUrl) {
    return false
  }

  try {
    const url = new URL(normalizedImageUrl)

    return (
      url.protocol === "http:" &&
      (LOCAL_IMAGE_HOSTS.has(url.hostname) || url.hostname.endsWith(".localhost"))
    )
  } catch {
    return false
  }
}