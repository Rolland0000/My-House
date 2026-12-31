import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Button,
  Card,
  DimensionRule,
  FileDropzone,
  FormField,
  Input,
  Select,
  Spinner,
} from "../../../shared/components";
import { ApiError } from "../../../shared/api/client";
import {
  MAX_ID_IMAGE_SIZE_BYTES,
  MAX_ID_PDF_SIZE_BYTES,
  MAX_IMAGE_DIMENSION_PX,
  MAX_NAME_LENGTH,
  MAX_PHONE_LENGTH,
} from "../../../shared/api/constants";
import { useFormatters } from "../../../shared/hooks/useFormatters";
import { OWNER_REQUEST_PATH } from "../../../shared/utils/siteLinks";
import { formatMegabytes, toWholeMegabytes } from "../../../shared/utils/format";
import {
  isCameroonPhone,
  isOptionalCameroonPhone,
  normalizePhone,
  PHONE_PLACEHOLDER,
} from "../../../shared/utils/phone";
import { useProfile } from "../../profile/hooks/useProfile";
import { useOwnerRequestStatus } from "../hooks/useOwnerRequestStatus";
import { useSubmitOwnerRequest } from "../hooks/useSubmitOwnerRequest";
import { publishPath } from "../publishPath";
import {
  preCheckImage,
  preCheckPdf,
  serverProblem,
  type DocumentProblem,
} from "../ownerRequestValidation";

type Modality = "photo" | "pdf";

interface FormValues {
  full_name: string;
  phone: string;
  secondary_phone: string;
  id_type: string;
  id_number: string;
}

const ID_TYPES = ["national_id", "passport", "driving_license"] as const;

type DocumentsMissing = "photosRequired" | "pdfRequired";

/** The size each document limit names in its message. */
const DOCUMENT_LIMIT_MB: Record<DocumentProblem, number> = {
  imageFormat: toWholeMegabytes(MAX_ID_IMAGE_SIZE_BYTES),
  imageSize: toWholeMegabytes(MAX_ID_IMAGE_SIZE_BYTES),
  pdfFormat: toWholeMegabytes(MAX_ID_PDF_SIZE_BYTES),
  pdfSize: toWholeMegabytes(MAX_ID_PDF_SIZE_BYTES),
};

function useDocumentErrorText() {
  const { t } = useTranslation("ownerRequest");
  return (problem: DocumentProblem | null) =>
    problem ? t(`form.documentErrors.${problem}`, { max: DOCUMENT_LIMIT_MB[problem] }) : null;
}

/** A file paired with the object URL created for it, so the URL is never
 *  computed anywhere but the moment the file is selected. */
interface FileWithPreview {
  file: File;
  previewUrl: string;
}

interface ImageSlotProps {
  label: string;
  selection: FileWithPreview | null;
  error: DocumentProblem | null;
  disabled: boolean;
  onSelect: (file: File) => void;
  onRemove: () => void;
}

function ImageSlot({ label, selection, error, disabled, onSelect, onRemove }: ImageSlotProps) {
  const { t } = useTranslation("ownerRequest");
  const errorText = useDocumentErrorText()(error);
  // Cleanup only — the URL itself is created where the file is selected, not
  // here, so this effect never needs to call setState.
  useEffect(() => {
    if (!selection) return;
    return () => URL.revokeObjectURL(selection.previewUrl);
  }, [selection]);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-text">{label}</p>
      {selection ? (
        <div className="flex items-center gap-3 rounded-sm border border-border bg-surface p-2">
          <img src={selection.previewUrl} alt={label} className="size-14 rounded-sm object-cover" />
          <span className="flex-1 truncate text-sm text-text">{selection.file.name}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onRemove}
            disabled={disabled}
          >
            {t("form.remove")}
          </Button>
        </div>
      ) : (
        <FileDropzone
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          disabled={disabled}
          hasError={Boolean(error)}
          label={t("form.photoDropzone", { side: label.toLowerCase() })}
          onFilesSelected={(files) => {
            const selected = files[0];
            if (selected) onSelect(selected);
          }}
        />
      )}
      {errorText && <p className="text-sm text-error">{errorText}</p>}
    </div>
  );
}

interface PdfSlotProps {
  file: File | null;
  error: DocumentProblem | null;
  disabled: boolean;
  onSelect: (file: File) => void;
  onRemove: () => void;
}

function PdfSlot({ file, error, disabled, onSelect, onRemove }: PdfSlotProps) {
  const { t } = useTranslation("ownerRequest");
  const { language } = useFormatters();
  const errorText = useDocumentErrorText()(error);
  return (
    <div className="flex flex-col gap-2">
      {file ? (
        <div className="flex items-center gap-3 rounded-sm border border-border bg-surface p-2">
          <span className="flex-1 truncate text-sm text-text">
            {t("form.fileSize", { name: file.name, size: formatMegabytes(file.size, language) })}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onRemove}
            disabled={disabled}
          >
            {t("form.remove")}
          </Button>
        </div>
      ) : (
        <FileDropzone
          accept="application/pdf"
          disabled={disabled}
          hasError={Boolean(error)}
          label={t("form.pdfDropzone")}
          onFilesSelected={(files) => {
            const selected = files[0];
            if (selected) onSelect(selected);
          }}
        />
      )}
      {errorText && <p className="text-sm text-error">{errorText}</p>}
    </div>
  );
}

function OwnerRequestForm() {
  const { t } = useTranslation(["ownerRequest", "common"]);
  const navigate = useNavigate();
  const { data: profile, isPending: profileLoading } = useProfile();
  const isSeeker = profile?.role === "seeker";
  const { data: request, isPending: requestLoading } = useOwnerRequestStatus({
    enabled: isSeeker,
  });
  const submit = useSubmitOwnerRequest();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: {
      full_name: "",
      phone: "",
      secondary_phone: "",
      id_type: "",
      id_number: "",
    },
  });

  // A ref, not state: writing it during the effect never triggers a render,
  // so it can't itself trigger the lint rule against setState-in-effect.
  const profilePrefilledRef = useRef(false);
  useEffect(() => {
    if (!profile || profilePrefilledRef.current) return;
    reset({
      full_name: [profile.first_name, profile.last_name].filter(Boolean).join(" "),
      phone: profile.phone ?? "",
      secondary_phone: "",
      id_type: "",
      id_number: "",
    });
    profilePrefilledRef.current = true;
  }, [profile, reset]);

  const [modality, setModality] = useState<Modality>("photo");
  const [front, setFront] = useState<FileWithPreview | null>(null);
  const [back, setBack] = useState<FileWithPreview | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [frontError, setFrontError] = useState<DocumentProblem | null>(null);
  const [backError, setBackError] = useState<DocumentProblem | null>(null);
  const [pdfError, setPdfError] = useState<DocumentProblem | null>(null);
  const [documentsError, setDocumentsError] = useState<DocumentsMissing | null>(null);

  function switchModality(next: Modality) {
    setModality(next);
    setFront(null);
    setBack(null);
    setPdfFile(null);
    setFrontError(null);
    setBackError(null);
    setPdfError(null);
    setDocumentsError(null);
  }

  const requestError = submit.error instanceof ApiError ? submit.error : null;

  function onSubmit(values: FormValues) {
    setDocumentsError(null);

    const documents = modality === "photo" ? [front?.file ?? null, back?.file ?? null] : [pdfFile];
    if (documents.some((file) => file === null)) {
      setDocumentsError(modality === "photo" ? "photosRequired" : "pdfRequired");
      return;
    }

    const formData = new FormData();
    formData.append("phone", normalizePhone(values.phone));
    const secondaryPhone = normalizePhone(values.secondary_phone);
    if (secondaryPhone) formData.append("secondary_phone", secondaryPhone);
    formData.append(
      "identity_data",
      JSON.stringify({
        full_name: values.full_name.trim(),
        id_type: values.id_type,
        id_number: values.id_number.trim(),
      })
    );
    for (const file of documents as File[]) {
      formData.append("documents", file);
    }

    submit.mutate(formData, {
      onSuccess: () => navigate("/owner-request/status"),
    });
  }

  if (profileLoading || (isSeeker && requestLoading)) {
    return (
      <div className="flex justify-center py-16">
        <Spinner size="lg" />
      </div>
    );
  }

  // An owner, or a seeker already waiting on a request, may land here after signing in.
  // Once this form submits, its own success handler opens the status page.
  const target = publishPath(profile?.role === "owner", request?.status === "pending");
  if (target !== OWNER_REQUEST_PATH && submit.isIdle) return <Navigate to={target} replace />;

  const disabled = submit.isPending;

  return (
    <div className="mx-auto w-full max-w-md px-4 py-12">
      <Card>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
          <div>
            <h1 className="text-2xl font-bold text-ink-900">{t("form.title")}</h1>
            <DimensionRule width={120} className="mt-3.5 mb-1" />
            <p className="text-sm text-text-muted">{t("form.intro")}</p>
          </div>

          <FormField
            label={t("form.phone")}
            required
            hint={t("form.phoneHint")}
            error={
              errors.phone &&
              (errors.phone.type === "required"
                ? t("form.phoneRequired")
                : t("common:validation.phone"))
            }
          >
            <Input
              type="tel"
              autoComplete="tel"
              placeholder={PHONE_PLACEHOLDER}
              maxLength={MAX_PHONE_LENGTH}
              disabled={disabled}
              hasError={Boolean(errors.phone)}
              {...register("phone", {
                required: true,
                setValueAs: normalizePhone,
                validate: isCameroonPhone,
              })}
            />
          </FormField>

          <FormField
            label={t("form.secondaryPhone")}
            hint={t("form.secondaryPhoneHint")}
            error={errors.secondary_phone && t("common:validation.phone")}
          >
            <Input
              type="tel"
              placeholder={PHONE_PLACEHOLDER}
              maxLength={MAX_PHONE_LENGTH}
              disabled={disabled}
              hasError={Boolean(errors.secondary_phone)}
              {...register("secondary_phone", { validate: isOptionalCameroonPhone })}
            />
          </FormField>

          <FormField
            label={t("form.fullName")}
            required
            error={errors.full_name && t("form.fullNameRequired")}
          >
            <Input
              maxLength={MAX_NAME_LENGTH}
              disabled={disabled}
              hasError={Boolean(errors.full_name)}
              {...register("full_name", { required: true })}
            />
          </FormField>

          <FormField
            label={t("form.idType")}
            required
            error={errors.id_type && t("form.idTypeRequired")}
          >
            <Select
              options={ID_TYPES.map((value) => ({ value, label: t(`form.idTypes.${value}`) }))}
              placeholder={t("form.idTypePlaceholder")}
              disabled={disabled}
              hasError={Boolean(errors.id_type)}
              {...register("id_type", { required: true })}
            />
          </FormField>

          <FormField
            label={t("form.idNumber")}
            required
            error={errors.id_number && t("form.idNumberRequired")}
          >
            <Input
              maxLength={MAX_NAME_LENGTH}
              disabled={disabled}
              hasError={Boolean(errors.id_number)}
              {...register("id_number", { required: true })}
            />
          </FormField>

          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold text-text">
              {t("form.document")} <span className="text-error">*</span>
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant={modality === "photo" ? "primary" : "secondary"}
                size="sm"
                disabled={disabled}
                onClick={() => switchModality("photo")}
              >
                {t("form.twoPhotos")}
              </Button>
              <Button
                type="button"
                variant={modality === "pdf" ? "primary" : "secondary"}
                size="sm"
                disabled={disabled}
                onClick={() => switchModality("pdf")}
              >
                {t("form.onePdf")}
              </Button>
            </div>

            {modality === "photo" ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <ImageSlot
                  label={t("form.front")}
                  selection={front}
                  error={frontError}
                  disabled={disabled}
                  onSelect={(file) => {
                    const problem = preCheckImage(file);
                    setFrontError(problem);
                    if (!problem) setFront({ file, previewUrl: URL.createObjectURL(file) });
                  }}
                  onRemove={() => {
                    setFront(null);
                    setFrontError(null);
                  }}
                />
                <ImageSlot
                  label={t("form.back")}
                  selection={back}
                  error={backError}
                  disabled={disabled}
                  onSelect={(file) => {
                    const problem = preCheckImage(file);
                    setBackError(problem);
                    if (!problem) setBack({ file, previewUrl: URL.createObjectURL(file) });
                  }}
                  onRemove={() => {
                    setBack(null);
                    setBackError(null);
                  }}
                />
              </div>
            ) : (
              <PdfSlot
                file={pdfFile}
                error={pdfError}
                disabled={disabled}
                onSelect={(file) => {
                  const problem = preCheckPdf(file);
                  setPdfError(problem);
                  if (!problem) setPdfFile(file);
                }}
                onRemove={() => {
                  setPdfFile(null);
                  setPdfError(null);
                }}
              />
            )}
            {documentsError && <p className="text-sm text-error">{t(`form.${documentsError}`)}</p>}
          </div>

          {requestError && (
            <Alert variant="error">
              {t(`form.submitErrors.${serverProblem(requestError)}`, {
                pixels: MAX_IMAGE_DIMENSION_PX,
              })}
            </Alert>
          )}

          <Button type="submit" isLoading={submit.isPending} className="self-start">
            {t("form.submit")}
          </Button>
        </form>
      </Card>
    </div>
  );
}

export { OwnerRequestForm };
