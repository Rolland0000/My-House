import { useEffect, useRef, useState, type TouchEvent, type TouchList } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { DOUBLE_TAP_VIEW, movedView, UNZOOMED, type Point, type ZoomView } from "../photoZoom";

interface PhotoViewerProps {
  src: string;
  alt: string;
  onClose: () => void;
}

const toPoints = (touches: TouchList): Point[] =>
  Array.from(touches, ({ clientX, clientY }) => ({ x: clientX, y: clientY }));

/** Full-screen photo. Page zoom is blocked, so the pinch is handled here. */
function PhotoViewer({ src, alt, onClose }: PhotoViewerProps) {
  const { t } = useTranslation();
  const [view, setView] = useState(UNZOOMED);
  // Touch events can outrun rendering: a new gesture starts from the latest view, not the rendered one.
  const latestView = useRef(UNZOOMED);
  const gesture = useRef<{ view: ZoomView; points: Point[] } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Focus moves to the close button and returns to the photo tapped once the viewer closes.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => previouslyFocused?.focus();
  }, []);

  // Close is the only control, so Tab stays on it.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Tab") event.preventDefault();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // A finger added or lifted starts a new gesture from the current view.
  function restartGesture(event: TouchEvent) {
    const points = toPoints(event.touches);
    gesture.current = points.length ? { view: latestView.current, points } : null;
  }

  function moveGesture(event: TouchEvent) {
    const start = gesture.current;
    if (!start) return;
    show(movedView(start.view, start.points, toPoints(event.touches), innerWidth, innerHeight));
  }

  function show(next: ZoomView) {
    latestView.current = next;
    setView(next);
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      className="fixed inset-0 z-50 touch-none overflow-hidden bg-black select-none"
      onTouchStart={restartGesture}
      onTouchMove={moveGesture}
      onTouchEnd={restartGesture}
      onTouchCancel={restartGesture}
    >
      <img
        src={src}
        alt={alt}
        onDoubleClick={() => show(view.scale > 1 ? UNZOOMED : DOUBLE_TAP_VIEW)}
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        className="size-full object-contain"
      />
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label={t("actions.close")}
        className="absolute top-[calc(0.5rem+env(safe-area-inset-top))] right-[calc(0.5rem+env(safe-area-inset-right))] flex size-11 items-center justify-center rounded-full bg-black/60 text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
      >
        <X className="size-6" aria-hidden="true" />
      </button>
    </div>,
    document.body
  );
}

export { PhotoViewer };
