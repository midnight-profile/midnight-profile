import test from 'node:test';
import assert from 'node:assert/strict';
import { asError, formatError } from './error.ts';

test('formatError walks message and cause', () => {
  const err = new Error('outer', { cause: new Error('inner') });
  assert.equal(formatError(err), 'outer — inner');
});

test('formatError stringifies a nested object instead of [object Object]', () => {
  const err = new Error('Unexpected error submitting scoped transaction \'<unnamed>\': Error', {
    cause: new Error('Error', { cause: { code: -32603, data: { info: 'insufficient funds' } } }),
  });
  const text = formatError(err);
  assert.match(text, /insufficient funds/);
  assert.doesNotMatch(text, /\[object Object\]/);
});

test('formatError JSON-stringifies unknown nested fields', () => {
  const err = new Error('Unexpected error submitting scoped transaction \'<unnamed>\': Error', {
    cause: new Error('Error', { cause: { verifierKeyMismatch: true, tx: { id: 'abc' } } }),
  });
  const text = formatError(err);
  assert.match(text, /verifierKeyMismatch/);
  assert.doesNotMatch(text, /\[object Object\]/);
});

test('asError keeps a useful Error and wraps a plain object', () => {
  const useful = new Error('nope');
  assert.equal(asError(useful), useful);
  const wrapped = asError({ code: 12, reason: 'rejected' }, 'wallet failed');
  assert.equal(wrapped.message, 'rejected — 12');
});

test('asError replaces a useless Error message with the nested object', () => {
  const err = new Error('Error', { cause: { code: -32603, data: { info: 'insufficient funds' } } });
  const wrapped = asError(err, 'wallet failed');
  assert.match(wrapped.message, /insufficient funds/);
  assert.notEqual(wrapped.message, 'Error');
});

test('formatError does not dump transaction bytes from a SubmissionError', () => {
  const err = {
    message: 'Unexpected error submitting scoped transaction \'<unnamed>\': Error',
    cause: {
      _id: 'Cause',
      _tag: 'Fail',
      failure: {
        message: 'Transaction submission error',
        cause: {
          message: 'Transaction submission failed',
          txData: { 0: 109, 1: 105, 2: 100, 3: 110, 4: 105, 5: 103, 6: 104, 7: 116 },
          cause: {},
          _tag: 'SubmissionError',
        },
        _tag: 'SubmissionError',
      },
    },
  };
  const text = formatError(err);
  assert.match(text, /Transaction submission failed/);
  assert.doesNotMatch(text, /"0":109/);
  assert.doesNotMatch(text, /txData/);
  assert.ok(text.length < 400);
});

test('formatError strips serialized tx JSON already inlined in Error.message', () => {
  const dumped = JSON.stringify({
    _id: 'Cause',
    _tag: 'Fail',
    failure: {
      message: 'Transaction submission error',
      cause: {
        message: 'Transaction submission failed',
        txData: { 0: 109, 1: 105, 2: 100, 3: 110 },
        cause: {},
        _tag: 'SubmissionError',
      },
      _tag: 'SubmissionError',
    },
  });
  const err = new Error(
    `Unexpected error submitting scoped transaction '<unnamed>': Error: ${dumped}`,
  );
  const wrapped = asError(err, 'Wallet failed to submit the transaction.');
  assert.match(wrapped.message, /Transaction submission failed/);
  assert.doesNotMatch(wrapped.message, /"0":109/);
  assert.ok(wrapped.message.length < 400);
});
