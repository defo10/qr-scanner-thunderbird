import { describe, expect, it } from 'vitest';
import { clampSize, resizeFromDrag } from './resize';

const viewport = { width: 1000, height: 800 };

describe('resizing the panel from its bottom-left handle', () => {
  it('grows wider when dragged left and taller when dragged down', () => {
    const size = resizeFromDrag({ width: 300, height: 200 }, { dx: -100, dy: 50 }, viewport);

    expect(size).toEqual({ width: 400, height: 250 });
  });

  it('never shrinks below 240 × 120 px', () => {
    const size = resizeFromDrag({ width: 300, height: 200 }, { dx: 500, dy: -500 }, viewport);

    expect(size).toEqual({ width: 240, height: 120 });
  });

  it('never grows beyond 90% of the viewport', () => {
    const size = resizeFromDrag({ width: 300, height: 200 }, { dx: -5000, dy: 5000 }, viewport);

    expect(size).toEqual({ width: 900, height: 720 });
  });

  it('pulls a resized panel back inside a viewport that got smaller', () => {
    const size = clampSize({ width: 900, height: 700 }, { width: 600, height: 400 });

    expect(size).toEqual({ width: 540, height: 360 });
  });
});
