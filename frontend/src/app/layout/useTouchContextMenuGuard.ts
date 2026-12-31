import { useEffect } from "react";

/** Where a long press keeps the browser menu, to copy or select text. */
const SELECTABLE = "input, textarea, [contenteditable], .selectable";

/** Stops a long press from opening the browser menu on links and photos (Chrome on Android).
 *  A mouse right-click keeps its menu. */
export function useTouchContextMenuGuard() {
  useEffect(() => {
    let isTouch = false;
    const onPointerDown = (event: PointerEvent) => {
      isTouch = event.pointerType === "touch";
    };
    const onContextMenu = (event: MouseEvent) => {
      if (isTouch && event.target instanceof Element && !event.target.closest(SELECTABLE)) {
        event.preventDefault();
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("contextmenu", onContextMenu);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("contextmenu", onContextMenu);
    };
  }, []);
}
