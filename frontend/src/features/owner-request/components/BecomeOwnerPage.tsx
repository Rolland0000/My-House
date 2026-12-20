import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { FileText, IdCard, Phone } from "lucide-react";
import { Card, buttonClasses } from "../../../shared/components";
import {
  MAX_ID_IMAGE_SIZE_BYTES,
  MAX_ID_PDF_SIZE_BYTES,
  MAX_PHOTOS_PER_LISTING,
} from "../../../shared/api/constants";
import { toWholeMegabytes } from "../../../shared/utils/format";
import {
  OWNER_LISTINGS_PATH,
  OWNER_REQUEST_PATH,
  OWNER_REQUEST_STATUS_PATH,
} from "../../../shared/utils/siteLinks";
import { useAuth } from "../../auth";
import { useProfile } from "../../profile/hooks/useProfile";
import { useOwnerRequestStatus } from "../hooks/useOwnerRequestStatus";

const STEPS = ["signIn", "apply", "review", "publish"] as const;

const DOCUMENTS = [
  { key: "identity", icon: IdCard },
  { key: "files", icon: FileText },
  { key: "phone", icon: Phone },
] as const;

/** The next step for this visitor. Admins can't apply, so they get none. */
function GuideAction() {
  const { t } = useTranslation("ownerRequest");
  const { status } = useAuth();
  const isSignedIn = status === "authenticated";
  const { data: profile } = useProfile({ enabled: isSignedIn });
  const isSeeker = isSignedIn && profile?.role === "seeker";
  const { data: request, isPending } = useOwnerRequestStatus({ enabled: isSeeker });

  if (isSeeker && isPending) return null;
  if (isSignedIn && !isSeeker) {
    return profile?.role === "owner" ? (
      <Link to={OWNER_LISTINGS_PATH} className={buttonClasses()}>
        {t("guide.goToSpace")}
      </Link>
    ) : null;
  }
  if (status !== "anonymous" && !isSeeker) return null;

  return request?.status === "pending" ? (
    <Link to={OWNER_REQUEST_STATUS_PATH} className={buttonClasses()}>
      {t("guide.track")}
    </Link>
  ) : (
    <Link to={OWNER_REQUEST_PATH} className={buttonClasses()}>
      {t("guide.apply")}
    </Link>
  );
}

function BecomeOwnerPage() {
  const { t } = useTranslation("ownerRequest");
  const limits = {
    imageMax: toWholeMegabytes(MAX_ID_IMAGE_SIZE_BYTES),
    pdfMax: toWholeMegabytes(MAX_ID_PDF_SIZE_BYTES),
    photoMax: MAX_PHOTOS_PER_LISTING,
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-4 py-10 sm:px-7 lg:py-14">
      <header>
        <h1 className="text-3xl leading-tight font-extrabold tracking-tight text-balance text-ink-900">
          {t("guide.title")}
        </h1>
        <p className="mt-3 max-w-[60ch] text-[16px] leading-relaxed text-ink-500">
          {t("guide.intro")}
        </p>
      </header>

      <section aria-labelledby="guide-steps">
        <h2 id="guide-steps" className="mb-4 text-xl font-bold text-ink-900">
          {t("guide.stepsTitle")}
        </h2>
        <ol className="grid gap-4 sm:grid-cols-2">
          {STEPS.map((step, index) => (
            <li key={step}>
              <Card className="flex h-full gap-4">
                <span
                  aria-hidden="true"
                  className="flex size-9 flex-none items-center justify-center rounded-sm bg-ink-900 text-base font-bold text-white"
                >
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-[16px] font-bold text-ink-900">
                    {t(`guide.steps.${step}.title`)}
                  </h3>
                  <p className="mt-1 text-base leading-relaxed text-ink-500">
                    {t(`guide.steps.${step}.text`, limits)}
                  </p>
                </div>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="guide-documents">
        <h2 id="guide-documents" className="mb-4 text-xl font-bold text-ink-900">
          {t("guide.documentsTitle")}
        </h2>
        <Card padding="none">
          <ul className="divide-y divide-border">
            {DOCUMENTS.map(({ key, icon: Icon }) => (
              <li key={key} className="flex gap-4 p-5">
                <Icon
                  className="mt-0.5 size-5 flex-none text-brass-600"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-base font-bold text-ink-900">
                    {t(`guide.documents.${key}.title`)}
                  </h3>
                  <p className="mt-0.5 text-base leading-relaxed text-ink-500">
                    {t(`guide.documents.${key}.text`, limits)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <div className="flex">
        <GuideAction />
      </div>
    </div>
  );
}

export { BecomeOwnerPage };
