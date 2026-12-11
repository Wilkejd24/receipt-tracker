/**
 * Wraps an async action so a call made while one is still running is ignored (returns null)
 * instead of starting a second copy. Used for "Repeat today", where a second run saves a second trip.
 */
export function singleFlight<A extends unknown[], R>(fn: (...args: A) => Promise<R>): (...args: A) => Promise<R | null> {
  let running = false;
  return async (...args: A) => {
    if (running) return null;
    running = true;
    try {
      return await fn(...args);
    } finally {
      running = false;
    }
  };
}
