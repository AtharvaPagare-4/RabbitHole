const QID_PATTERN = /^Q[1-9]\d{0,14}$/;
const PID_PATTERN = /^P[1-9]\d{0,12}$/;

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'en.wikipedia.org',
  'www.wikipedia.org',
  'www.wikidata.org',
  'wikidata.org',
  'commons.wikimedia.org',
  'upload.wikimedia.org',
]);

export function isValidQid(value: unknown): value is string {
  return typeof value === 'string' && QID_PATTERN.test(value.trim());
}

export function isValidPid(value: unknown): value is string {
  return typeof value === 'string' && PID_PATTERN.test(value.trim());
}

/**
 * Strips invisible control and bidirectional override characters and enforces safe
 * string bounds for user-entered notes and untrusted API text.
 * Plain text characters (including <, >, quotes) are preserved for safe React text rendering.
 */
export function sanitizeText(value: unknown, maxLength = 1200): string {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim();
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

/**
 * Validates external URLs strictly before rendering links or opening tabs.
 * Blocks javascript:, data:, vbscript:, file:, embedded credentials, and untrusted origins when restricted.
 */
export function validateExternalUrl(
  rawUrl: unknown,
  options?: { restrictToWikimedia?: boolean }
): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    if (parsed.protocol === 'http:') {
      parsed.protocol = 'https:';
    }
    if (options?.restrictToWikimedia && !ALLOWED_EXTERNAL_HOSTS.has(parsed.hostname.toLowerCase())) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function buildWikidataUrl(qid: string): string {
  if (!isValidQid(qid)) return 'https://www.wikidata.org/';
  return `https://www.wikidata.org/wiki/${encodeURIComponent(qid)}`;
}

export function buildWikipediaUrl(title: string | null | undefined): string | null {
  if (typeof title !== 'string') return null;
  const normalized = sanitizeText(title, 300).replace(/\s+/g, '_');
  if (!normalized) return null;
  return validateExternalUrl(`https://en.wikipedia.org/wiki/${encodeURIComponent(normalized)}`, {
    restrictToWikimedia: true,
  });
}

export function buildWikimediaImageUrl(filename: string | null | undefined): string | null {
  if (typeof filename !== 'string') return null;
  const cleaned = filename.trim().replace(/\s+/g, '_');
  if (!cleaned || cleaned.includes('..') || cleaned.includes('/') || cleaned.includes('\\')) {
    return null;
  }
  return validateExternalUrl(
    `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(cleaned)}?width=640`,
    { restrictToWikimedia: true }
  );
}

export function safeOpenExternalUrl(rawUrl: unknown): boolean {
  const safe = validateExternalUrl(rawUrl, { restrictToWikimedia: true });
  if (!safe) return false;
  const win = window.open(safe, '_blank', 'noopener,noreferrer');
  if (win) {
    win.opener = null;
  }
  return true;
}

export function generateSafeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function formatSafeDate(raw: unknown): string {
  if (typeof raw !== 'string' && !(raw instanceof Date) && typeof raw !== 'number') {
    return 'Date unavailable.';
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return 'Date unavailable.';
  }
  return parsed.toLocaleDateString();
}
