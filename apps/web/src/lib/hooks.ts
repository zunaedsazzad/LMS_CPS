"use client";

import * as React from "react";

import { ApiClientError } from "@/lib/api-client";

interface AsyncState<T> {
  /** The query key this data was loaded for. */
  key: string;
  data: T | null;
  error: string | null;
}

/**
 * Loads data for a query key, and re-loads when that key changes.
 *
 * `loading` is DERIVED — it is true whenever the loaded data belongs to a key
 * other than the current one — rather than being a flag flipped at the top of
 * the effect. That is what keeps the effect free of synchronous state writes,
 * and it also makes the two impossible to disagree: there is no window where
 * `loading` is false while the data on screen is for the previous query.
 *
 * A stale response is discarded on unmount or key change, so a slow earlier
 * request cannot land after a faster later one and overwrite it.
 *
 * A **null key means "not yet"** — nothing is fetched and `loading` is false.
 * That is what lets a dialog's data live in the panel that owns it without the
 * request firing while the dialog is closed. Reported as idle rather than
 * loading, because a spinner for a request nobody made is a lie.
 */
export function useAsyncData<T>(
  key: string | null,
  load: () => Promise<T>,
  fallbackError = "Something went wrong.",
) {
  const [state, setState] = React.useState<AsyncState<T>>({
    key: "",
    data: null,
    error: null,
  });

  /*
   * `load` is a new closure every render, so it cannot be a dependency without
   * re-firing on every unrelated re-render. It is kept in a ref instead, and
   * the ref is written in its OWN effect declared above the fetch — effects run
   * in declaration order, so the latest closure is always in place before the
   * fetch reads it, and nothing touches a ref during render.
   */
  const loadRef = React.useRef(load);

  React.useEffect(() => {
    loadRef.current = load;
  });

  React.useEffect(() => {
    if (key === null) return;
    let cancelled = false;

    loadRef
      .current()
      .then((data) => {
        if (!cancelled) setState({ key, data, error: null });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          key,
          data: null,
          error: error instanceof ApiClientError ? error.message : fallbackError,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [key, fallbackError]);

  return {
    data: state.key === key ? state.data : null,
    error: state.key === key ? state.error : null,
    loading: key !== null && state.key !== key,
    /** The previous page's data, so a list can stay on screen while reloading. */
    staleData: state.data,
  };
}

/**
 * A value read from `localStorage`, kept in sync across tabs.
 *
 * `useSyncExternalStore` rather than an effect: the server has no storage, so
 * it renders `serverValue` and the client swaps in the stored one during
 * hydration — no flash, and no state write inside an effect.
 *
 * Every access is wrapped: reading and writing both throw in private modes and
 * when a browser is set to block site data, and a preference failing to persist
 * must never break the control it belongs to.
 */
export function useStoredValue(
  storageKey: string,
  serverValue: string | null = null,
): [string | null, (value: string) => void] {
  const subscribe = React.useCallback((onChange: () => void) => {
    window.addEventListener("storage", onChange);
    return () => window.removeEventListener("storage", onChange);
  }, []);

  const getSnapshot = React.useCallback(() => {
    try {
      return localStorage.getItem(storageKey);
    } catch {
      return null;
    }
  }, [storageKey]);

  const getServerSnapshot = React.useCallback(() => serverValue, [serverValue]);

  const value = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const set = React.useCallback(
    (next: string) => {
      try {
        localStorage.setItem(storageKey, next);
        // `storage` only fires in OTHER tabs, so this one needs telling.
        window.dispatchEvent(new StorageEvent("storage", { key: storageKey }));
      } catch {
        // Storage refused. The caller's own state still updates for this view.
      }
    },
    [storageKey],
  );

  return [value, set];
}

/**
 * The current time, as a value a component may read during render.
 *
 * `Date.now()` called inline is impure: React may re-render at any moment and
 * get a different answer, and on a server-rendered page the server's clock and
 * the browser's disagree, so the markup mismatches at hydration.
 *
 * Two things make this safe. The snapshot is **quantised** to the tick
 * interval, so it is stable between ticks and `useSyncExternalStore` does not
 * loop. And the server snapshot is whatever the server passed down, so the
 * first paint renders against the time the page was built rather than the epoch
 * — a course starting tomorrow does not briefly render as already started.
 */
export function useNow(serverNow: number, tickMs = 60_000): number {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const id = window.setInterval(onChange, tickMs);
      return () => window.clearInterval(id);
    },
    [tickMs],
  );

  const getSnapshot = React.useCallback(
    () => Math.floor(Date.now() / tickMs) * tickMs,
    [tickMs],
  );

  const getServerSnapshot = React.useCallback(() => serverNow, [serverNow]);

  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Debounces a value, so typing produces one request rather than one per key. */
export function useDebounced<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = React.useState(value);

  React.useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(id);
  }, [value, delayMs]);

  return debounced;
}

/**
 * Whether the element has scrolled into view at least once.
 *
 * One-shot: entrance animations must not replay on every scroll past. Reports
 * true immediately where `IntersectionObserver` is missing, so content is never
 * left stuck at `opacity: 0`.
 */
export function useInView<T extends HTMLElement>(threshold = 0.15) {
  const ref = React.useRef<T>(null);
  const [inView, setInView] = React.useState(false);

  React.useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if (typeof IntersectionObserver === "undefined") {
      // In a timeout, not inline: a synchronous write here would be a cascading
      // render during the same commit.
      const id = window.setTimeout(() => setInView(true), 0);
      return () => window.clearTimeout(id);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  return { ref, inView };
}
