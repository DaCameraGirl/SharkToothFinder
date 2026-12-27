import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ request: vi.fn(), current: vi.fn(), last: vi.fn() }));
vi.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: phone.request,
  getCurrentPositionAsync: phone.current,
  getLastKnownPositionAsync: phone.last,
}));

import { findPosition, POSITION_LIMIT_MS } from './position';

const place = { coords: { latitude: 30, longitude: -81, accuracy: 9 } };

describe('findPosition', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    phone.request.mockResolvedValue({ status: 'granted' });
    phone.last.mockResolvedValue(null);
  });
  afterEach(() => vi.useRealTimers());

  it('returns the current position', async () => {
    phone.current.mockResolvedValue(place);
    expect(await findPosition()).toEqual(place.coords);
  });

  it('gives up when the phone never answers, so a save cannot hang', async () => {
    phone.current.mockReturnValue(new Promise(() => undefined));
    const result = findPosition();
    await vi.advanceTimersByTimeAsync(POSITION_LIMIT_MS);
    expect(await result).toBe('unavailable');
  });

  it('uses a recent position when a new one takes too long', async () => {
    phone.current.mockReturnValue(new Promise(() => undefined));
    phone.last.mockResolvedValue(place);
    const result = findPosition();
    await vi.advanceTimersByTimeAsync(POSITION_LIMIT_MS);
    expect(await result).toEqual(place.coords);
  });

  it('tells a refusal from a failure', async () => {
    phone.request.mockResolvedValue({ status: 'denied' });
    expect(await findPosition()).toBe('denied');
    phone.request.mockResolvedValue({ status: 'granted' });
    phone.current.mockRejectedValue(new Error('off'));
    expect(await findPosition()).toBe('unavailable');
  });
});
