import LocalizedClientLink from "@modules/common/components/localized-client-link"
import ChevronDown from "@modules/common/icons/chevron-down"
import { getLocale } from "@lib/data/locale-actions"
import { listLocales } from "@lib/data/locales"
import { getStorefrontSettings } from "@lib/data/currency"
import { getUiCopy } from "@lib/ui-copy"
import LanguageQaSwitch from "@modules/layout/components/language-qa-switch"
import MedusaCTA from "@modules/layout/components/medusa-cta"

const CHECKOUT_BRAND_NAME = "SilkRoad-Tec"

const getCheckoutBrandName = (storeName: string) => {
  const normalized = storeName.trim()

  if (!normalized || /^medusa store$/i.test(normalized)) {
    return CHECKOUT_BRAND_NAME
  }

  return normalized
}

export default async function CheckoutLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [locales, currentLocale, storeSettings] = await Promise.all([
    listLocales(),
    getLocale(),
    getStorefrontSettings(),
  ])
  const backToCartLabel = getUiCopy(currentLocale, "checkoutBackToCart")
  const backLabel = getUiCopy(currentLocale, "checkoutBack")
  const storeName = getCheckoutBrandName(storeSettings.storeName)

  return (
    <div
      className="w-full relative small:min-h-screen"
      style={{ background: "var(--bg)" }}
    >
      <div
        className="border-b"
        style={{
          background:
            "linear-gradient(180deg, color-mix(in srgb, var(--nav-bg) 92%, transparent), color-mix(in srgb, var(--surface) 96%, transparent))",
          borderColor: "var(--border)",
          boxShadow: "0 10px 30px color-mix(in srgb, #000 8%, transparent)",
          backdropFilter: "blur(18px)",
        }}
      >
        <nav className="flex min-h-16 items-center content-container justify-between gap-4 py-3">
          <LocalizedClientLink
            href="/cart"
            className="flex items-center gap-x-2 flex-1 basis-0 rounded-full border px-3 py-2 transition-colors"
            data-testid="back-to-cart-link"
            style={{
              borderColor: "var(--border)",
              background: "var(--surface2)",
              color: "var(--text)",
            }}
          >
            <ChevronDown className="rotate-90" size={16} />
            <span className="mt-px hidden small:block text-xs font-semibold uppercase tracking-[0.18em]">
              {backToCartLabel}
            </span>
            <span className="mt-px block small:hidden text-xs font-semibold uppercase tracking-[0.18em]">
              {backLabel}
            </span>
          </LocalizedClientLink>
          <LocalizedClientLink
            href="/"
            className="flex items-center justify-center gap-2 text-center"
            data-testid="store-link"
          >
            <span
              className="font-syne text-lg small:text-xl font-black tracking-[0.14em]"
              style={{ color: "var(--text)" }}
            >
              {storeName}
            </span>
            <span
              className="hidden small:inline-flex rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.24em]"
              style={{
                color: "var(--teal)",
                borderColor: "color-mix(in srgb, var(--teal) 30%, transparent)",
                background: "color-mix(in srgb, var(--teal) 12%, transparent)",
              }}
            >
              Secure checkout
            </span>
          </LocalizedClientLink>
          <div className="flex-1 basis-0 flex justify-end">
            <LanguageQaSwitch
              locales={locales}
              currentLocale={currentLocale}
              compact
            />
          </div>
        </nav>
      </div>
      <div className="relative" data-testid="checkout-container">{children}</div>
      <div className="py-4 w-full flex items-center justify-center">
        <MedusaCTA />
      </div>
    </div>
  )
}
