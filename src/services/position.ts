import * as Location from 'expo-location';

/** Without a signal a phone can search for its position for minutes, or never answer. */
export const POSITION_LIMIT_MS = 12_000;
/** A position older than this could belong to another stretch of beach. */
const RECENT_MS = 2 * 60_000;

export type Position = Location.LocationObjectCoords | 'denied' | 'unavailable';

/** Asks for permission if needed. Always answers, and never throws. */
export async function findPosition(): Promise<Position> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return 'denied';
    const limit = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), POSITION_LIMIT_MS);
    });
    const current = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
    const found =
      (await Promise.race([current, limit])) ?? (await Location.getLastKnownPositionAsync({ maxAge: RECENT_MS }));
    return found?.coords ?? 'unavailable';
  } catch {
    return 'unavailable';
  } finally {
    clearTimeout(timer);
  }
}
