import { useTranslation } from "react-i18next";
import { useFormatters } from "../../../shared/hooks/useFormatters";
import { PRICE_CURRENCY } from "../../../shared/utils/format";

interface ListingPriceProps {
  price: number;
  className?: string;
  unitClassName?: string;
}

function ListingPrice({ price, className, unitClassName }: ListingPriceProps) {
  const { t } = useTranslation();
  const { formatPrice } = useFormatters();

  return (
    <span className={className}>
      {formatPrice(price)}{" "}
      <span className={unitClassName}>{t("price.perMonth", { currency: PRICE_CURRENCY })}</span>
    </span>
  );
}

export { ListingPrice };
