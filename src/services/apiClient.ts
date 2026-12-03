import { API_CONFIG } from '../utils/constants';

export type ApiErrorCode =
  | 'OFFLINE'
  | 'TIMEOUT'
  | 'RATE_LIMITED'
  | 'ABORTED'
  | 'MALFORMED'
  | 'HTTP_ERROR'
  | 'UNKNOWN';

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly retryable: boolean;

  constructor(code: ApiErrorCode, message: string, retryable = true) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.retryable = retryable;
  }
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const responseCache = new Map<string, CacheEntry<unknown>>();

function pruneCacheIfNeeded() {
  if (responseCache.size < API_CONFIG.MAX_CACHE_ENTRIES) return;
  const now = Date.now();
  for (const [key, entry] of responseCache.entries()) {
    if (entry.expiresAt <= now) {
      responseCache.delete(key);
    }
  }
  // If still oversized, remove oldest inserted entries
  while (responseCache.size >= API_CONFIG.MAX_CACHE_ENTRIES) {
    const firstKey = responseCache.keys().next().value;
    if (firstKey === undefined) break;
    responseCache.delete(firstKey);
  }
}

export function getCachedValue<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    responseCache.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setCachedValue<T>(key: string, value: T, ttlMs = API_CONFIG.CACHE_TTL_MS): void {
  pruneCacheIfNeeded();
  responseCache.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiError('ABORTED', 'Request was cancelled.', false));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(new ApiError('ABORTED', 'Request was cancelled.', false));
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface FetchJsonOptions {
  cacheKey?: string;
  timeoutMs?: number;
  retries?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

interface InFlightEntry<T> {
  promise: Promise<T>;
  subscribers: number;
  abortUpstream: () => void;
}

const inFlightRequests = new Map<string, InFlightEntry<unknown>>();

function raceWithCallerSignal<T>(promise: Promise<T>, signal?: AbortSignal, onCallerAbort?: () => void): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    onCallerAbort?.();
    return Promise.reject(new ApiError('ABORTED', 'Request was cancelled.', false));
  }
  return new Promise<T>((resolve, reject) => {
    const handleAbort = () => {
      onCallerAbort?.();
      reject(new ApiError('ABORTED', 'Request was cancelled.', false));
    };
    signal.addEventListener('abort', handleAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', handleAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', handleAbort);
        reject(err);
      }
    );
  });
}

/**
 * Executes a cached, deduplicated, timeout-guarded, retry-safe JSON fetch.
 * Never exposes raw server/network stack traces.
 */
export async function fetchJsonSafe<T>(url: string, options: FetchJsonOptions = {}): Promise<T> {
  const {
    cacheKey,
    timeoutMs = API_CONFIG.REQUEST_TIMEOUT_MS,
    retries = API_CONFIG.MAX_RETRIES,
    signal,
    headers,
  } = options;

  if (signal?.aborted) {
    throw new ApiError('ABORTED', 'Request was cancelled.', false);
  }

  if (cacheKey) {
    const cached = getCachedValue<T>(cacheKey);
    if (cached !== null) {
      return cached;
    }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError('OFFLINE', 'You appear to be offline. Check your connection and try again.', true);
  }

  const dedupeKey = cacheKey || url;
  const existing = inFlightRequests.get(dedupeKey) as InFlightEntry<T> | undefined;
  if (existing) {
    existing.subscribers += 1;
    let decremented = false;
    const release = () => {
      if (decremented) return;
      decremented = true;
      existing.subscribers = Math.max(0, existing.subscribers - 1);
      if (existing.subscribers === 0) {
        existing.abortUpstream();
      }
    };
    return raceWithCallerSignal(
      existing.promise.finally(release),
      signal,
      release
    );
  }

  const upstreamController = new AbortController();
  const entry: InFlightEntry<T> = {
    promise: Promise.resolve(undefined as unknown as T),
    subscribers: 1,
    abortUpstream: () => upstreamController.abort('all_callers_aborted'),
  };

  const runRequest = async (): Promise<T> => {
    let attempt = 0;

    while (true) {
      if (upstreamController.signal.aborted) {
        throw new ApiError('ABORTED', 'Request was cancelled.', false);
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort('timeout'), timeoutMs);

      const forwardAbort = () => controller.abort('caller');
      upstreamController.signal.addEventListener('abort', forwardAbort, { once: true });

      try {
        const response = await fetch(url, {
          method: 'GET',
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            ...headers,
          },
        });

        clearTimeout(timeoutId);
        upstreamController.signal.removeEventListener('abort', forwardAbort);

        if (response.status === 429) {
          throw new ApiError(
            'RATE_LIMITED',
            'Public research servers are temporarily busy. Please wait a moment and try again.',
            true
          );
        }

        if (response.status === 400 || response.status === 404) {
          throw new ApiError(
            'HTTP_ERROR',
            "Couldn't load this connection.",
            false
          );
        }

        if (response.status >= 500) {
          throw new ApiError(
            'HTTP_ERROR',
            "Couldn't load this connection. Try again.",
            true
          );
        }

        if (!response.ok) {
          throw new ApiError(
            'HTTP_ERROR',
            "Couldn't load this connection. Try again.",
            false
          );
        }

        let parsed: unknown;
        try {
          parsed = await response.json();
        } catch {
          throw new ApiError(
            'MALFORMED',
            'Received an unexpected response from the knowledge archive.',
            false
          );
        }

        if (parsed === null || typeof parsed !== 'object') {
          throw new ApiError(
            'MALFORMED',
            'Received an unexpected response from the knowledge archive.',
            false
          );
        }

        if (cacheKey) {
          setCachedValue(cacheKey, parsed as T);
        }

        return parsed as T;
      } catch (err) {
        clearTimeout(timeoutId);
        upstreamController.signal.removeEventListener('abort', forwardAbort);

        if (upstreamController.signal.aborted) {
          throw new ApiError('ABORTED', 'Request was cancelled.', false);
        }

        let apiErr: ApiError;
        if (err instanceof ApiError) {
          apiErr = err;
        } else if (controller.signal.aborted && controller.signal.reason === 'timeout') {
          apiErr = new ApiError('TIMEOUT', 'The request took too long. Please try again.', true);
        } else if (err instanceof DOMException && err.name === 'AbortError') {
          apiErr = new ApiError('TIMEOUT', 'The request took too long. Please try again.', true);
        } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          apiErr = new ApiError(
            'OFFLINE',
            'You appear to be offline. Check your connection and try again.',
            true
          );
        } else {
          apiErr = new ApiError('UNKNOWN', "Couldn't load this connection. Try again.", true);
        }

        const shouldRetry =
          apiErr.retryable &&
          apiErr.code !== 'RATE_LIMITED' &&
          attempt < retries;

        if (!shouldRetry) {
          throw apiErr;
        }

        attempt += 1;
        const backoff = API_CONFIG.RETRY_BASE_DELAY_MS * Math.pow(2, attempt - 1);
        await sleep(backoff, upstreamController.signal);
      }
    }
  };

  entry.promise = runRequest().finally(() => {
    inFlightRequests.delete(dedupeKey);
  });

  inFlightRequests.set(dedupeKey, entry as InFlightEntry<unknown>);

  let decremented = false;
  const release = () => {
    if (decremented) return;
    decremented = true;
    entry.subscribers = Math.max(0, entry.subscribers - 1);
    if (entry.subscribers === 0) {
      entry.abortUpstream();
    }
  };

  return raceWithCallerSignal(entry.promise.finally(release), signal, release);
}
