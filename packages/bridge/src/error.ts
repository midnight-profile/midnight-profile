const SKIP_KEYS = new Set([
  'txData',
  'tx',
  'serialized',
  'proof',
  'raw',
  'buffer',
  'stack',
  'spanTrace',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isByteMap(value: unknown): boolean {
  if (value instanceof Uint8Array || ArrayBuffer.isView(value)) return true;
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  if (keys.length < 4) return false;
  return keys.every((key) => /^\d+$/.test(key));
}

function pushText(parts: string[], text: unknown): void {
  const value = String(text ?? '').trim().replace(/:\s*$/, '');
  if (!value || value === '[object Object]' || value === 'Error') return;
  if (value.length > 280) return;
  if (parts.includes(value)) return;
  parts.push(value);
}

function looksDumped(text: string): boolean {
  return (
    text.includes('"txData"') ||
    (text.length > 400 && text.includes('{"'))
  );
}

function extractEmbedded(text: string, parts: string[], seen: Set<object>): boolean {
  const start = text.indexOf('{');
  if (start < 0) return false;
  const prefix = text.slice(0, start).replace(/:\s*Error\s*$/i, '').trim();
  if (prefix) pushText(parts, prefix);
  try {
    walk(JSON.parse(text.slice(start)), parts, seen);
    return true;
  } catch {
    return false;
  }
}

function compactCopy(value: unknown, depth = 0): unknown {
  if (depth > 4 || value == null || typeof value === 'function') return undefined;
  if (typeof value !== 'object') return value;
  if (isByteMap(value)) return undefined;
  if (Array.isArray(value)) {
    if (value.length > 16) return undefined;
    return value
      .map((item) => compactCopy(item, depth + 1))
      .filter((item) => item !== undefined);
  }
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (SKIP_KEYS.has(key) || key === 'message' || key === 'cause' || key === 'failure') continue;
    const copied = compactCopy(item, depth + 1);
    if (copied === undefined || copied === null) continue;
    if (typeof copied === 'object' && !Array.isArray(copied) && Object.keys(copied).length === 0) {
      continue;
    }
    out[key] = copied;
  }
  return Object.keys(out).length ? out : undefined;
}

function walk(value: unknown, parts: string[], seen: Set<object>): void {
  if (value == null) return;
  if (typeof value === 'string') {
    if (looksDumped(value) && extractEmbedded(value, parts, seen)) return;
    pushText(parts, value);
    return;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    pushText(parts, value);
    return;
  }
  if (!isPlainObject(value) || seen.has(value) || isByteMap(value)) return;
  seen.add(value);

  const before = parts.length;
  if (typeof value.message === 'string') {
    if (looksDumped(value.message)) {
      extractEmbedded(value.message, parts, seen);
    } else if (value.message !== 'Error') {
      pushText(parts, value.message);
    }
  } else if (value.message != null) {
    walk(value.message, parts, seen);
  }

  if (value.failure != null) walk(value.failure, parts, seen);

  for (const key of ['error', 'reason', 'detail', 'info', 'code', 'status', 'body', 'data']) {
    if (value[key] != null && value[key] !== value.message && !isByteMap(value[key])) {
      walk(value[key], parts, seen);
    }
  }
  if (value.cause != null && !isByteMap(value.cause)) walk(value.cause, parts, seen);

  if (parts.length === before) {
    const compact = compactCopy(value);
    if (compact) {
      try {
        const json = JSON.stringify(compact);
        if (json.length <= 280) pushText(parts, json);
      } catch {
        /* ignore */
      }
    }
  }
  if (parts.length === before && typeof value._tag === 'string') {
    pushText(parts, value._tag);
  }
}

export function formatError(err: unknown): string {
  const parts: string[] = [];
  walk(err, parts, new Set());
  const text = parts.join(' — ');
  return text.length > 480 ? `${text.slice(0, 477)}…` : text;
}

export function asError(err: unknown, fallback?: string): Error {
  if (err instanceof Error && err.message && err.message !== 'Error' && err.message.length < 280) {
    return err;
  }
  const text = formatError(err) || fallback || 'Something went wrong.';
  return new Error(text, { cause: err });
}
