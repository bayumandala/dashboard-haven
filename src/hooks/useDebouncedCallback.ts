import { useCallback, useEffect, useRef } from "react";

export type DebouncedCallback<A extends unknown[]> = ((...args: A) => void) & {
  flush: () => void;
  cancel: () => void;
};

export function useDebouncedCallback<A extends unknown[]>(
  fn: (...args: A) => void,
  delay: number,
): DebouncedCallback<A> {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const timerRef = useRef<number | null>(null);
  const pendingRef = useRef<A | null>(null);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingRef.current = null;
  }, []);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (pendingRef.current !== null) {
      const args = pendingRef.current;
      pendingRef.current = null;
      fnRef.current(...args);
    }
  }, []);

  const debounced = useCallback(
    (...args: A) => {
      pendingRef.current = args;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (pendingRef.current !== null) {
          const pending = pendingRef.current;
          pendingRef.current = null;
          fnRef.current(...pending);
        }
      }, delay);
    },
    [delay],
  );

  useEffect(
    () => () => {
      cancel();
    },
    [cancel],
  );

  return Object.assign(debounced, { flush, cancel });
}
