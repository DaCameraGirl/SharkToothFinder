/** The phone did not finish in time. The work itself cannot be stopped, only no longer waited for. */
export class TooSlowError extends Error {}

/** Passes on the result of `work`, or fails after `ms`. A result that comes later goes to `late` and nowhere else. */
export function withLimit<T>(work: Promise<T>, ms: number, late?: (result: T) => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let over = false;
    const timer = setTimeout(() => {
      over = true;
      reject(new TooSlowError(`Not finished after ${ms} ms`));
    }, ms);
    work.then(
      (result) => {
        clearTimeout(timer);
        if (over) late?.(result);
        else resolve(result);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
