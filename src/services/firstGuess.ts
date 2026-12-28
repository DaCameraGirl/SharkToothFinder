import { isolateObject } from '@/cv/objectMask';
import { guessLandmarks, Landmarks } from '@/services/geometry';
import { ImageFrame, Point2D } from '@/types/domain';

/**
 * Guesses the points of the tooth inside an area the person marked by two corners. Points and
 * corners are fractions of the photo. Null when the tooth does not stand out from the sand.
 */
export function guessInArea(frame: ImageFrame, a: Point2D, b: Point2D): Landmarks | null {
  const box = {
    x: Math.min(a.x, b.x) * frame.width,
    y: Math.min(a.y, b.y) * frame.height,
    width: Math.abs(a.x - b.x) * frame.width,
    height: Math.abs(a.y - b.y) * frame.height,
  };
  const found = isolateObject(frame, box, 0.05); // People draw a loose area, unlike the detector's tight boxes.
  const guess = found && guessLandmarks(found.mask, found.crop.width, found.crop.height);
  if (!guess) return null;
  const place = (p: Point2D): Point2D => ({
    x: Math.min(1, (found.origin.x + p.x * found.crop.width * found.shrink) / frame.width),
    y: Math.min(1, (found.origin.y + p.y * found.crop.height * found.shrink) / frame.height),
  });
  return Object.fromEntries(Object.entries(guess).map(([key, p]) => [key, place(p)]));
}
