import test from 'node:test';
import assert from 'node:assert/strict';
import { bytesToHandle, handleToBytes, parseOwnerHex, writeKind } from './handle.ts';

test('handle bytes round-trip and pad to 32', () => {
  const bytes = handleToBytes('@Ada-Lovelace');
  assert.equal(bytes.length, 32);
  assert.equal(bytesToHandle(bytes), 'ada-lovelace');
  assert.equal(bytes[12], 0);
});

test('rejects a short handle', () => {
  assert.throws(() => handleToBytes('ab'));
});

test('writeKind registers new handles and updates only when replacing', () => {
  assert.equal(writeKind(false, false), 'register');
  assert.equal(writeKind(true, true), 'update');
  assert.throws(() => writeKind(true, false), /taken/i);
  assert.throws(() => writeKind(false, true), /no such handle/i);
});

test('parseOwnerHex accepts 32-byte hex and rejects junk', () => {
  const bytes = parseOwnerHex('aa'.repeat(32));
  assert.equal(bytes.length, 32);
  assert.equal(bytes[0], 0xaa);
  assert.throws(() => parseOwnerHex('00'.repeat(32)), /empty/i);
  assert.throws(() => parseOwnerHex('zz'), /64 hex/i);
  assert.throws(() => parseOwnerHex('aa'.repeat(16)), /64 hex/i);
});
