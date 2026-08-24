import test from 'node:test';
import assert from 'node:assert/strict';
import {
  memoryPrivateState,
  proofProviderFromWallet,
  proofUrlFromWallet,
  walletEndpoints,
} from './lace.ts';

test('get returns seeded owner state after a contract is bound', async () => {
  const secret = new Uint8Array(32).fill(7);
  const store = memoryPrivateState({ secret });
  store.setContractAddress('aa'.repeat(32));
  const found = await store.get('profile-owner');
  assert.ok(found);
  assert.equal(found.secret, secret);
});

test('stored private state wins over the seed', async () => {
  const secret = new Uint8Array(32).fill(7);
  const next = { secret: new Uint8Array(32).fill(9) };
  const store = memoryPrivateState({ secret });
  store.setContractAddress('bb'.repeat(32));
  await store.set('profile-owner', next);
  const found = await store.get('profile-owner');
  assert.ok(found);
  assert.equal(found.secret, next.secret);
});

test('proof URL comes from the wallet configuration', async () => {
  const url = await proofUrlFromWallet({
    getConfiguration: async () => ({ proverServerUri: 'http://127.0.0.1:6300/' }),
  });
  assert.equal(url, 'http://127.0.0.1:6300');
});

test('proof URL falls back to Lace serviceUriConfig', async () => {
  const url = await proofUrlFromWallet({
    serviceUriConfig: async () => ({ proofServer: 'http://127.0.0.1:6300' }),
  });
  assert.equal(url, 'http://127.0.0.1:6300');
});

test('proof URL can come from the initial Lace connector', async () => {
  const url = await proofUrlFromWallet(
    {},
    { serviceUriConfig: async () => ({ proofServer: 'http://127.0.0.1:6300' }) },
  );
  assert.equal(url, 'http://127.0.0.1:6300');
});

test('proof URL keeps whatever Lace configured, including the hosted server', async () => {
  const url = await proofUrlFromWallet({
    getConfiguration: async () => ({
      proverServerUri: 'https://proof-server.preview.midnight.network',
    }),
  });
  assert.equal(url, 'https://proof-server.preview.midnight.network');
});

test('wallet endpoints take proof server and indexer from Lace', async () => {
  const endpoints = await walletEndpoints({
    getConfiguration: async () => ({
      proverServerUri: 'https://proof.example/',
      indexerUri: 'https://indexer.example/api',
      indexerWsUri: 'wss://indexer.example/ws',
    }),
  });
  assert.equal(endpoints.proofServer, 'https://proof.example');
  assert.equal(endpoints.indexer, 'https://indexer.example/api');
  assert.equal(endpoints.indexerWs, 'wss://indexer.example/ws');
});

test('wallet endpoints ignore Blockfrost node URL as indexer', async () => {
  const { isBrowserIndexerUrl } = await import('./lace.ts');
  assert.equal(isBrowserIndexerUrl('https://blockfrost.lw.iog.io/midnight-preview'), false);
  assert.equal(
    isBrowserIndexerUrl('https://indexer.preview.midnight.network/api/v4/graphql'),
    true,
  );
  const endpoints = await walletEndpoints({
    getConfiguration: async () => ({
      proverServerUri: 'https://proof.example/',
      indexerUri: 'https://blockfrost.lw.iog.io/midnight-preview',
      substrateNodeUri: 'https://blockfrost.lw.iog.io/midnight-preview',
    }),
  });
  assert.equal(endpoints.indexer, null);
  assert.equal(endpoints.node, 'https://blockfrost.lw.iog.io/midnight-preview');
});

test('proof URL is required from the wallet', async () => {
  await assert.rejects(
    () => proofUrlFromWallet({ getConfiguration: async () => ({}) }),
    /did not provide a proof server/,
  );
});

test('proof provider uses the Lace proof-server URL, not getProvingProvider', async () => {
  const proving = {
    async check() { return []; },
    async prove() { return new Uint8Array([1]); },
  };
  const provider = await proofProviderFromWallet(
    {
      api: {
        getProvingProvider: async () => proving,
        getConfiguration: async () => ({
          proverServerUri: 'https://proof-server.preview.midnight.network',
        }),
      },
    },
    {},
  );
  let used: unknown;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const proven = await (provider as any).proveTx({
    prove(inner: unknown) {
      used = inner;
      return 'ok';
    },
  });
  assert.equal(proven, 'ok');
  assert.notEqual(used, proving);
});
