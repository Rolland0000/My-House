/** Safari on iOS ignores `user-scalable=no`, so its pinch zoom is cancelled here. The touch
 *  events still reach the photo viewer, which zooms the photo itself. */
export function blockPageZoom() {
  // Gesture events are WebKit only; Safari on a Mac keeps its trackpad zoom.
  if (!("ongesturestart" in window) || !matchMedia("(pointer: coarse)").matches) return;
  const cancel = (event: Event) => event.preventDefault();
  document.addEventListener("gesturestart", cancel);
  document.addEventListener("gesturechange", cancel);
  document.addEventListener(
    "touchmove",
    (event) => {
      if (event.touches.length > 1) cancel(event);
    },
    { passive: false }
  );
}
