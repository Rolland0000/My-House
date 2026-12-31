import { useState } from "react";
import { useTranslation } from "react-i18next";

interface PhotoStripProps {
  photos: { id: string; url: string; alt: string }[];
  onOpen: (index: number) => void;
}

/** Screen-wide photos, one at a time, swiped sideways. */
function PhotoStrip({ photos, onOpen }: PhotoStripProps) {
  const { t } = useTranslation("listings");
  const [current, setCurrent] = useState(0);

  return (
    <div className="relative">
      <div
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
        onScroll={({ currentTarget }) =>
          setCurrent(Math.round(currentTarget.scrollLeft / currentTarget.clientWidth))
        }
      >
        {photos.map((photo, index) => (
          <button
            key={photo.id}
            type="button"
            aria-haspopup="dialog"
            onClick={() => onOpen(index)}
            className="w-full shrink-0 snap-center focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none focus-visible:ring-inset"
          >
            <img
              src={photo.url}
              alt={photo.alt}
              loading={index > 0 ? "lazy" : undefined}
              className="aspect-[4/3] w-full object-cover"
            />
          </button>
        ))}
      </div>
      {photos.length > 1 && (
        <p
          aria-live="polite"
          className="absolute right-3 bottom-3 rounded-sm bg-black/60 px-2 py-1 text-sm font-semibold text-white"
        >
          <span aria-hidden="true">
            {current + 1} / {photos.length}
          </span>
          <span className="sr-only">
            {t("detail.photoPosition", { current: current + 1, total: photos.length })}
          </span>
        </p>
      )}
    </div>
  );
}

export { PhotoStrip };
