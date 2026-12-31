import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { UserRound } from "lucide-react";
import { Alert, Button, FileDropzone, useToast } from "../../../shared/components";
import {
  ACCEPTED_IMAGE_TYPES,
  MAX_IMAGE_DIMENSION_PX,
  MAX_IMAGE_SIZE_BYTES,
} from "../../../shared/api/constants";
import { toWholeMegabytes } from "../../../shared/utils/format";
import { isDisplayableMediaUrl } from "../../../shared/utils/mediaUrl";
import { preCheck, serverProblem, type AvatarProblem } from "../avatarValidation";
import { useUploadAvatar } from "../hooks/useUploadAvatar";

interface AvatarUploadProps {
  avatarUrl: string | null;
  initials?: string;
}

function AvatarUpload({ avatarUrl, initials }: AvatarUploadProps) {
  const { t } = useTranslation(["profile", "common"]);
  const maxMegabytes = toWholeMegabytes(MAX_IMAGE_SIZE_BYTES);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [problem, setProblem] = useState<AvatarProblem | null>(null);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const { showToast } = useToast();
  const upload = useUploadAvatar();

  // Frees the object URL when it is replaced and when the component unmounts.
  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function clearSelection() {
    setFile(null);
    setPreviewUrl(null);
  }

  function handleFilesSelected(files: File[]) {
    const selected = files[0];
    if (!selected) return;

    const localProblem = preCheck(selected);
    setProblem(localProblem);
    if (localProblem) {
      clearSelection();
      return;
    }

    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  }

  function handleUpload() {
    if (!file) return;
    upload.mutate(file, {
      onSuccess: () => {
        clearSelection();
        showToast(t("avatar.updated"), { variant: "success" });
      },
      onError: (error) => setProblem(serverProblem(error)),
    });
  }

  const rawUrl = previewUrl ?? (avatarUrl === brokenUrl ? null : avatarUrl);
  const displayedUrl = rawUrl && isDisplayableMediaUrl(rawUrl) ? rawUrl : null;

  return (
    <section className="flex flex-col gap-4 border-b border-border pb-6">
      <div className="flex items-center gap-4">
        <div className="size-13 shrink-0 overflow-hidden bg-ink-900">
          {displayedUrl ? (
            <img
              src={displayedUrl}
              alt={t("avatar.alt")}
              className="size-full object-cover"
              onError={() => {
                // A failed local blob preview must not mark the server's
                // avatar as broken — only the real avatarUrl can be broken.
                if (!previewUrl) setBrokenUrl(avatarUrl);
              }}
            />
          ) : initials ? (
            <div
              className="flex size-full items-center justify-center text-base font-semibold text-white"
              aria-hidden="true"
            >
              {initials}
            </div>
          ) : (
            <div className="flex size-full items-center justify-center" aria-hidden="true">
              <UserRound className="size-8 text-white" />
            </div>
          )}
        </div>
        <div>
          <h2 className="text-base font-semibold text-text">{t("avatar.title")}</h2>
          <p className="text-sm text-text-muted">{t("avatar.hint", { max: maxMegabytes })}</p>
        </div>
      </div>

      {file ? (
        <div className="flex gap-2">
          <Button onClick={handleUpload} isLoading={upload.isPending}>
            {t("avatar.upload")}
          </Button>
          <Button variant="secondary" onClick={clearSelection} disabled={upload.isPending}>
            {t("common:actions.cancel")}
          </Button>
        </div>
      ) : (
        <FileDropzone
          accept={ACCEPTED_IMAGE_TYPES.join(",")}
          onFilesSelected={handleFilesSelected}
          hasError={Boolean(problem)}
          label={t("avatar.dropzone")}
        />
      )}

      {problem && (
        <Alert variant="error">
          {t(`avatar.errors.${problem}`, { max: maxMegabytes, pixels: MAX_IMAGE_DIMENSION_PX })}
        </Alert>
      )}
    </section>
  );
}

export { AvatarUpload };
