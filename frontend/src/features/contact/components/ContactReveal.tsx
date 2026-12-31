import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Phone } from "lucide-react";
import { Alert, Button, buttonClasses, useToast } from "../../../shared/components";
import { cn } from "../../../shared/utils/cn";
import { useLoginPath } from "../../../shared/hooks/useLoginPath";
import { contactErrorKind } from "../contactError";
import { useListingContact } from "../hooks/useListingContact";
import { telHref } from "../phoneLinks";
import { PhoneNumber } from "./PhoneNumber";

/** `hidden` covers the owner and a viewer not known yet; an admin gets a note instead of the button. */
export type ContactAccess = "sign-in" | "reveal" | "admin" | "hidden";

interface ContactRevealProps {
  listingId: string;
  access: ContactAccess;
  /** Only the action, for a bar: no notes, and a single Call link once revealed. */
  compact?: boolean;
}

function ContactReveal({ listingId, access, compact = false }: ContactRevealProps) {
  const { t } = useTranslation("contact");
  const signInPath = useLoginPath();

  const action =
    access === "sign-in" ? (
      <Link to={signInPath} className={cn(buttonClasses(), "w-fit")}>
        {t("reveal.signIn")}
      </Link>
    ) : access === "reveal" ? (
      <OwnerContact listingId={listingId} compact={compact} />
    ) : null;
  if (compact) return action;

  return (
    <div className="mt-4 flex flex-col gap-4">
      {action}
      {access === "admin" && <Alert variant="info">{t("reveal.adminNote")}</Alert>}
      {/* role="note": a role="alert" would be announced every time the page loads. */}
      <Alert variant="warning" role="note" title={t("reveal.safetyTitle")}>
        {t("reveal.safetyText")}
      </Alert>
    </div>
  );
}

function OwnerContact({ listingId, compact }: { listingId: string; compact: boolean }) {
  const { t } = useTranslation(["contact", "common"]);
  const { data: contact, error, isFetching, refetch } = useListingContact(listingId);
  const revealedRef = useRef<HTMLDivElement>(null);
  const focusOnReveal = useRef(false);
  const { showToast } = useToast();

  // The button disappears on reveal, so focus moves to the numbers.
  useEffect(() => {
    if (contact && focusOnReveal.current) {
      focusOnReveal.current = false;
      revealedRef.current?.focus();
    }
  }, [contact]);

  async function reveal() {
    focusOnReveal.current = true;
    const result = await refetch();
    // The bar has no room for the card's messages.
    const kind = compact && result.error ? contactErrorKind(result.error) : null;
    if (kind === "not-found") showToast(t("reveal.notFound"), { variant: "info" });
    else if (kind === "rate-limited") showToast(t("reveal.rateLimited"), { variant: "warning" });
    else if (kind === "other") showToast(t("reveal.loadFailed"), { variant: "error" });
  }

  if (contact) {
    return (
      <div
        ref={revealedRef}
        // The full card announces the numbers; the bar would repeat them.
        role={compact ? undefined : "status"}
        tabIndex={-1}
        className="flex flex-col gap-4 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        {compact ? (
          <a
            href={telHref(contact.phone)}
            aria-label={t("phone.callLabel", { phone: contact.phone })}
            className={buttonClasses()}
          >
            <Phone className="size-4" aria-hidden="true" />
            {t("phone.call")}
          </a>
        ) : (
          <>
            <PhoneNumber label={t("reveal.mainNumber")} phone={contact.phone} />
            {contact.secondary_phone && (
              <PhoneNumber label={t("reveal.secondNumber")} phone={contact.secondary_phone} />
            )}
          </>
        )}
      </div>
    );
  }

  const errorKind = error ? contactErrorKind(error) : null;
  if (errorKind === "not-found") {
    return compact ? null : <Alert variant="info">{t("reveal.notFound")}</Alert>;
  }
  if (errorKind === "other" && !compact) {
    return (
      <Alert variant="error" title={t("reveal.loadFailed")}>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-2"
          isLoading={isFetching}
          onClick={reveal}
        >
          {t("common:actions.retry")}
        </Button>
      </Alert>
    );
  }

  // A cached 401 is only seen after signing in again, so it shows the button.
  const isRateLimited = errorKind === "rate-limited";
  return (
    <>
      <Button
        type="button"
        className="w-fit"
        isLoading={isFetching}
        disabled={isRateLimited}
        onClick={reveal}
      >
        {t("reveal.contactOwner")}
      </Button>
      {isRateLimited && !compact && <Alert variant="warning">{t("reveal.rateLimited")}</Alert>}
    </>
  );
}

export { ContactReveal };
