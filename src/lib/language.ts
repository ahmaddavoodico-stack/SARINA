export type SarinaLanguageKey = "fa" | "ar" | "az" | "en";
export type SarinaLocale = "fa-IR" | "ar" | "az-Latn-AZ" | "en";

export const SARINA_LANGUAGE_REGISTRY = {
  fa: { locale: "fa-IR", label: "فارسی", direction: "rtl" },
  ar: { locale: "ar", label: "العربية", direction: "rtl" },
  az: { locale: "az-Latn-AZ", label: "Azərbaycanca", direction: "ltr" },
  en: { locale: "en", label: "English", direction: "ltr" },
} as const;

export function localeForLanguageKey(key: SarinaLanguageKey): SarinaLocale {
  return SARINA_LANGUAGE_REGISTRY[key].locale;
}

export function languageKeyFromLocale(locale: string | null | undefined): SarinaLanguageKey | null {
  if (!locale) return null;
  const base = locale.trim().toLowerCase().split("-")[0];
  return base === "fa" || base === "ar" || base === "az" || base === "en" ? base : null;
}

export function directionForLocale(locale: string): "rtl" | "ltr" {
  const key = languageKeyFromLocale(locale);
  return key === "fa" || key === "ar" ? "rtl" : "ltr";
}

export function isSupportedSarinaLocale(locale: string): locale is SarinaLocale {
  return Object.values(SARINA_LANGUAGE_REGISTRY).some(entry => entry.locale === locale);
}
