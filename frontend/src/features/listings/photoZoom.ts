export interface ZoomView {
  scale: number;
  x: number;
  y: number;
}

export interface Point {
  x: number;
  y: number;
}

export const UNZOOMED: ZoomView = { scale: 1, x: 0, y: 0 };
export const DOUBLE_TAP_VIEW: ZoomView = { scale: 2.5, x: 0, y: 0 };
const MAX_SCALE = 4;

const clamp = (value: number, limit: number) => Math.min(Math.max(value, -limit), limit);
const spread = ([a, b]: Point[]) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (points: Point[]): Point => ({
  x: points.reduce((sum, { x }) => sum + x, 0) / points.length,
  y: points.reduce((sum, { y }) => sum + y, 0) / points.length,
});

/** The view once the fingers moved from `from` to `to`: two fingers' spread scales it and their
 *  midpoint pans it, never past the edges of a `width` × `height` frame. */
export function movedView(
  start: ZoomView,
  from: Point[],
  to: Point[],
  width: number,
  height: number
): ZoomView {
  const isPinch = from.length > 1 && to.length > 1 && spread(from) > 0;
  const rawScale = isPinch ? (start.scale * spread(to)) / spread(from) : start.scale;
  const scale = Math.min(Math.max(rawScale, 1), MAX_SCALE);
  if (scale === 1) return UNZOOMED;
  const [before, after] = [midpoint(from), midpoint(to)];
  return {
    scale,
    x: clamp(start.x + after.x - before.x, (width * (scale - 1)) / 2),
    y: clamp(start.y + after.y - before.y, (height * (scale - 1)) / 2),
  };
}
