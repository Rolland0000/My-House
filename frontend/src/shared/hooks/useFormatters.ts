import { useTranslation } from "react-i18next";
import { toAppLanguage } from "../i18n/language";
import { formatDate, formatPrice } from "../utils/format";

/** Price and date formatters bound to the active language; the caller re-renders when it changes. */
export function useFormatters() {
  const { i18n } = useTranslation();
  const language = toAppLanguage(i18n.language);
  return {
    language,
    formatPrice: (price: number) => formatPrice(price, language),
    formatDate: (isoTimestamp: string) => formatDate(isoTimestamp, language),
  };
}
