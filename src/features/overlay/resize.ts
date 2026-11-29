export interface Size {
  readonly width: number;
  readonly height: number;
}

const MIN: Size = { width: 240, height: 120 };
const MAX_FRACTION = 0.9;

const clamp = (value: number, min: number, max: number) => Math.round(Math.min(Math.max(value, min), Math.max(min, max)));

export function clampSize(size: Size, viewport: Size): Size {
  return {
    width: clamp(size.width, MIN.width, viewport.width * MAX_FRACTION),
    height: clamp(size.height, MIN.height, viewport.height * MAX_FRACTION),
  };
}

// The panel is anchored to the right edge and the handle sits bottom left, so
// dragging left widens it and dragging down makes it taller.
export function resizeFromDrag(start: Size, delta: { readonly dx: number; readonly dy: number }, viewport: Size): Size {
  return clampSize({ width: start.width - delta.dx, height: start.height + delta.dy }, viewport);
}
