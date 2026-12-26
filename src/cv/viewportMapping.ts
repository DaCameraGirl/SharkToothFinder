import { BoundingBox } from '@/types/domain';

/** `cover` matches a live camera preview, `contain` matches a letterboxed photo. */
export type FitMode = 'cover' | 'contain';

export interface Size {
  width: number;
  height: number;
}

/**
 * Maps a 0..1 box in image space to view pixels, accounting for the scaling and
 * centering applied when the image is cropped (cover) or letterboxed (contain).
 * `mirrored` is for previews that are flipped on screen, as webcams are.
 */
export function mapNormalizedBoxToView(
  box: BoundingBox,
  image: Size,
  view: Size,
  fit: FitMode,
  mirrored = false
): BoundingBox {
  if (image.width <= 0 || image.height <= 0 || view.width <= 0 || view.height <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const sx = view.width / image.width;
  const sy = view.height / image.height;
  const scale = fit === 'cover' ? Math.max(sx, sy) : Math.min(sx, sy);
  const drawnW = image.width * scale;
  const drawnH = image.height * scale;
  const offsetX = (view.width - drawnW) / 2;
  const offsetY = (view.height - drawnH) / 2;
  return {
    x: offsetX + (mirrored ? 1 - box.x - box.width : box.x) * drawnW,
    y: offsetY + box.y * drawnH,
    width: box.width * drawnW,
    height: box.height * drawnH,
  };
}

/** True when any part of a mapped box is inside the view. */
export function isBoxVisible(box: BoundingBox, view: Size): boolean {
  return (
    box.x + box.width > 0 &&
    box.y + box.height > 0 &&
    box.x < view.width &&
    box.y < view.height
  );
}
