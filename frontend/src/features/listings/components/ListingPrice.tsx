import { useTranslation } from "react-i18next";
import { useFormatters } from "../../../shared/hooks/useFormatters";
import { PRICE_CURRENCY } from "../../../shared/utils/format";
import type { ListingAmenity } from "../api";
import { priceUnit } from "../listingFeatures";

interface ListingPriceProps {
  price: number;
  amenities: readonly ListingAmenity[];
  className?: string;
  unitClassName?: string;
}

function ListingPrice({ price, amenities, className, unitClassName }: ListingPriceProps) {
  const { t } = useTranslation();
  const { formatPrice } = useFormatters();
  const unitKey = priceUnit(amenities) === "night" ? "price.perNight" : "price.perMonth";

  return (
    <span className={className}>
      {formatPrice(price)}{" "}
      <span className={unitClassName}>{t(unitKey, { currency: PRICE_CURRENCY })}</span>
    </span>
  );
}

export { ListingPrice };
