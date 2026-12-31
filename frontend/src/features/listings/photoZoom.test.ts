import { describe, expect, it } from "vitest";
import { movedView, UNZOOMED } from "./photoZoom";

const FRAME = [400, 800] as const;
const pair = (x1: number, x2: number, y = 100) => [
  { x: x1, y },
  { x: x2, y },
];

describe("movedView", () => {
  it("scales with the spread of two fingers", () => {
    expect(movedView(UNZOOMED, pair(100, 200), pair(50, 250), ...FRAME).scale).toBe(2);
  });

  it("never zooms out below the photo's size, nor past 4x", () => {
    expect(movedView(UNZOOMED, pair(100, 300), pair(150, 250), ...FRAME)).toEqual(UNZOOMED);
    expect(movedView(UNZOOMED, pair(100, 110), pair(0, 400), ...FRAME).scale).toBe(4);
  });

  it("pans a zoomed photo with one finger", () => {
    const zoomed = { scale: 2, x: 0, y: 0 };
    expect(movedView(zoomed, [{ x: 10, y: 10 }], [{ x: 40, y: 30 }], ...FRAME)).toEqual({
      scale: 2,
      x: 30,
      y: 20,
    });
  });

  it("stops the pan at the photo's edges", () => {
    const zoomed = { scale: 2, x: 0, y: 0 };
    const moved = movedView(zoomed, [{ x: 0, y: 0 }], [{ x: 900, y: -900 }], ...FRAME);
    expect(moved).toEqual({ scale: 2, x: 200, y: -400 });
  });

  it("ignores a pan at the photo's size", () => {
    expect(movedView(UNZOOMED, [{ x: 0, y: 0 }], [{ x: 50, y: 0 }], ...FRAME)).toEqual(UNZOOMED);
  });

  it("ignores two fingers starting on the same point", () => {
    expect(movedView(UNZOOMED, pair(100, 100), pair(0, 300), ...FRAME)).toEqual(UNZOOMED);
  });
});
