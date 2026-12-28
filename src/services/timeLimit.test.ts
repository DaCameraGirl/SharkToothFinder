import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooSlowError, withLimit } from './timeLimit';

describe('withLimit', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('passes on a result or an error that comes in time', async () => {
    await expect(withLimit(Promise.resolve('file'), 1000)).resolves.toBe('file');
    await expect(withLimit(Promise.reject(new Error('disk full')), 1000)).rejects.toThrow('disk full');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives up on work that never ends, as when the web engine of the phone freezes', async () => {
    const result = withLimit(new Promise(() => undefined), 1000);
    const check = expect(result).rejects.toBeInstanceOf(TooSlowError);
    await vi.advanceTimersByTimeAsync(1000);
    await check;
  });

  it('hands a late result only to the cleanup', async () => {
    let finish: (v: string) => void = () => undefined;
    const late = vi.fn();
    const check = expect(withLimit(new Promise<string>((r) => (finish = r)), 1000, late)).rejects.toBeInstanceOf(TooSlowError);
    await vi.advanceTimersByTimeAsync(1000);
    await check;
    finish('file');
    await vi.advanceTimersByTimeAsync(0);
    expect(late).toHaveBeenCalledWith('file');
  });
});
