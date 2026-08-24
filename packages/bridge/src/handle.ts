export function handleToBytes(handle: string): Uint8Array {
  const text = String(handle)
    .trim()
    .replace(/^@/, '')
    .toLowerCase();
  const encoded = new TextEncoder().encode(text);
  if (encoded.length < 3 || encoded.length > 24) {
    throw new Error('handle must be 3–24 characters');
  }
  const out = new Uint8Array(32);
  out.set(encoded);
  return out;
}

export function bytesToHandle(bytes: Uint8Array): string {
  const end = bytes.indexOf(0);
  const slice = end === -1 ? bytes : bytes.subarray(0, end);
  return new TextDecoder().decode(slice);
}

export function writeKind(taken: boolean, replace: boolean): 'update' | 'register' {
  if (taken && !replace) {
    throw new Error('Handle is taken.');
  }
  if (!taken && replace) {
    throw new Error('No such handle.');
  }
  return taken ? 'update' : 'register';
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b: number) => b.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(hex: string): Uint8Array {
  const text = hex.startsWith('0x') ? hex.slice(2) : hex;
  if (text.length % 2 !== 0) {
    throw new Error('hex length must be even');
  }
  const out = new Uint8Array(text.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(text.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function parseOwnerHex(hex: string): Uint8Array {
  const text = String(hex || '').trim();
  if (!/^(0x)?[0-9a-f]{64}$/i.test(text)) {
    throw new Error('Receive code must be 64 hex characters.');
  }
  const bytes = hexToBytes(text);
  if (bytes.every((b) => b === 0)) {
    throw new Error('Receive code is empty.');
  }
  return bytes;
}
