import { Buffer } from 'buffer';
import { setNetworkId } from '@midnight-ntwrk/midnight-js-network-id';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import { FetchZkConfigProvider } from '@midnight-ntwrk/midnight-js-fetch-zk-config-provider';
import { deployContract, submitCallTx } from '@midnight-ntwrk/midnight-js-contracts';
import {
  CompiledDirectoryContract,
  ledger,
  ownerWitnesses,
  pureCircuits,
} from '../../../contracts/web.js';
import { handleToBytes, writeKind, bytesToHex, hexToBytes, parseOwnerHex } from './handle.ts';
import {
  connectWallet,
  isBrowserIndexerUrl,
  laceProviders,
  memoryPrivateState,
  proofProviderFromWallet,
  walletEndpoints,
  type LaceWalletProviders,
  type WalletEndpoints,
} from './lace.ts';
import { formatError } from './error.ts';
import { listPeople as fetchPeopleFromIndexer } from './people.ts';

export type ProfileConfig = {
  network: string;
  contract?: string;
  indexer?: string;
  indexer_ws?: string;
};

type ProfileSession = {
  connector: unknown;
  api: unknown;
  wallet: LaceWalletProviders;
  label: string;
  endpoints: WalletEndpoints;
  ownerKey: string;
  privateState?: ReturnType<typeof memoryPrivateState<{ secret: Uint8Array }>>;
  proofProvider?: unknown;
};

export function profileAssetBase(): string {
  const base = typeof window !== 'undefined' ? window.__PROFILE_BASE__ || '/' : '/';
  const path = base.endsWith('/') ? base : `${base}/`;
  return `${window.location.origin}${path}`;
}

function useNodeBuffer(): void {
  (globalThis as { Buffer: typeof Buffer }).Buffer = Buffer;
}

function browserFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, { ...init, cache: 'no-store' });
}

const SECRET_KEY = 'midnight-profile.owner-secret';

let session: ProfileSession | null = null;

function randomSecret(): Uint8Array {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytes;
}

function parseSecret(saved: string | null): Uint8Array | null {
  if (!saved || !/^[0-9a-f]{64}$/i.test(saved)) return null;
  return hexToBytes(saved);
}

function hasScopedKeys(prefix: string): boolean {
  try {
    return Object.keys(localStorage).some((key) => key.startsWith(`${prefix}.`));
  } catch {
    return false;
  }
}

function loadSecret(walletId: string): Uint8Array {
  const scoped = walletId ? `${SECRET_KEY}.${walletId}` : SECRET_KEY;
  const saved = parseSecret(localStorage.getItem(scoped));
  if (saved) return saved;
  if (walletId && !hasScopedKeys(SECRET_KEY)) {
    const legacy = parseSecret(localStorage.getItem(SECRET_KEY));
    if (legacy) {
      localStorage.setItem(scoped, bytesToHex(legacy));
      return legacy;
    }
  }
  const fresh = randomSecret();
  localStorage.setItem(scoped, bytesToHex(fresh));
  return fresh;
}

function walletIdOf(wallet: LaceWalletProviders): string {
  try {
    const key = typeof wallet.getCoinPublicKey === 'function' ? wallet.getCoinPublicKey() : '';
    return String(key || wallet.label || '').trim();
  } catch {
    return String(wallet.label || '').trim();
  }
}

export async function connect(networkId?: string): Promise<ProfileSession> {
  if (session) return session;
  useNodeBuffer();
  const { connector, api } = await connectWallet(networkId);
  const endpoints = await walletEndpoints(api, connector);
  const wallet = await laceProviders(api);
  session = {
    connector,
    api,
    wallet,
    label: wallet.label,
    endpoints,
    ownerKey: walletIdOf(wallet),
  };
  return session;
}

export function disconnect(): void {
  session = null;
}

export function currentSession(): ProfileSession | null {
  return session;
}

const PRIVATE_STATE_ID = 'profile-owner';

async function providersFor(config: ProfileConfig) {
  if (!session) {
    throw new Error('Connect a wallet first.');
  }
  const secret = loadSecret(session.ownerKey);
  setNetworkId(config.network as never);
  if (!session.privateState) {
    session.privateState = memoryPrivateState({ secret });
  }
  const zkConfigProvider = new FetchZkConfigProvider(
    `${profileAssetBase()}zk`,
    browserFetch,
  );
  if (!session.endpoints) {
    session.endpoints = await walletEndpoints(session.api, session.connector);
  }
  if (!session.proofProvider) {
    session.proofProvider = await proofProviderFromWallet(session, zkConfigProvider);
  }
  // Prefer Lace indexer; fall back to Pages config. Never use substrateNodeUri (Blockfrost).
  const fromWallet = session.endpoints.indexer;
  const fromConfig = config.indexer;
  const indexer = (fromWallet && isBrowserIndexerUrl(fromWallet) ? fromWallet : null)
    || (fromConfig && isBrowserIndexerUrl(fromConfig) ? fromConfig : null)
    || fromWallet
    || fromConfig;
  if (!indexer) {
    throw new Error('This wallet did not provide an indexer. Set one in Lace (Midnight settings).');
  }
  if (!isBrowserIndexerUrl(indexer)) {
    throw new Error(
      'Lace returned a node URL where an indexer is required. Check Lace Midnight indexer settings (not Blockfrost/node).',
    );
  }
  const indexerWs = session.endpoints.indexerWs
    ?? config.indexer_ws
    ?? `${indexer.replace('https://', 'wss://').replace('http://', 'ws://')}/ws`;
  // Midnight SDK generics are stricter than Lace/browser wiring allows.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const providers: any = {
    publicDataProvider: indexerPublicDataProvider(indexer, indexerWs),
    zkConfigProvider,
    proofProvider: session.proofProvider,
    walletProvider: session.wallet,
    midnightProvider: session.wallet,
    privateStateProvider: session.privateState,
  };
  return { providers, secret };
}

async function bindPrivateState(
  provider: ReturnType<typeof memoryPrivateState<{ secret: Uint8Array }>>,
  contract: string,
  secret: Uint8Array,
): Promise<void> {
  provider.setContractAddress(contract);
  const current = await provider.get(PRIVATE_STATE_ID);
  if (!current) {
    await provider.set(PRIVATE_STATE_ID, { secret });
  }
}

export async function deploy(config: ProfileConfig): Promise<string> {
  const { providers, secret } = await providersFor(config);
  const deployed = await (deployContract as (p: unknown, o: unknown) => Promise<{
    deployTxData: { public: { contractAddress: string } };
  }>)(providers, {
    compiledContract: CompiledDirectoryContract,
    privateStateId: PRIVATE_STATE_ID,
    initialPrivateState: { secret },
    witnesses: ownerWitnesses(secret),
  });
  return deployed.deployTxData.public.contractAddress;
}

export async function publish({
  handle,
  name,
  bio,
  picture,
  links,
  config,
  replace = false,
}: {
  handle: string;
  name: string;
  bio: string;
  picture: string;
  links: unknown;
  config: ProfileConfig;
  replace?: boolean;
}): Promise<void> {
  if (!config.contract) {
    throw new Error('Deploy the directory contract first.');
  }
  const { providers, secret } = await providersFor(config);
  await bindPrivateState(providers.privateStateProvider, config.contract, secret);
  const state = await providers.publicDataProvider.queryContractState(config.contract);
  const key = handleToBytes(handle);
  const taken = Boolean(state && ledger(state.data).records.member(key));
  const packed = typeof links === 'string' ? links : JSON.stringify(links || {});
  const circuitId = writeKind(taken, Boolean(replace));
  const args = [key, name, bio, picture, packed];

  await (submitCallTx as (p: unknown, o: unknown) => Promise<unknown>)(providers, {
    compiledContract: CompiledDirectoryContract,
    contractAddress: config.contract,
    privateStateId: PRIVATE_STATE_ID,
    circuitId,
    args,
    witnesses: ownerWitnesses(secret),
  });
}

export async function offerTransfer({
  handle,
  owner,
  config,
}: {
  handle: string;
  owner: string;
  config: ProfileConfig;
}): Promise<void> {
  if (!config.contract) {
    throw new Error('Deploy the directory contract first.');
  }
  const next = parseOwnerHex(owner);
  const { providers, secret } = await providersFor(config);
  await bindPrivateState(providers.privateStateProvider, config.contract, secret);
  const key = handleToBytes(handle);
  if (bytesToHex(pureCircuits.cardOf(secret, key)) === bytesToHex(next)) {
    throw new Error('That wallet already owns this handle.');
  }
  await (submitCallTx as (p: unknown, o: unknown) => Promise<unknown>)(providers, {
    compiledContract: CompiledDirectoryContract,
    contractAddress: config.contract,
    privateStateId: PRIVATE_STATE_ID,
    circuitId: 'offerTransfer',
    args: [key, next],
    witnesses: ownerWitnesses(secret),
  });
}

export async function cancelOffer({
  handle,
  config,
}: {
  handle: string;
  config: ProfileConfig;
}): Promise<void> {
  if (!config.contract) {
    throw new Error('Deploy the directory contract first.');
  }
  const { providers, secret } = await providersFor(config);
  await bindPrivateState(providers.privateStateProvider, config.contract, secret);
  const key = handleToBytes(handle);
  await (submitCallTx as (p: unknown, o: unknown) => Promise<unknown>)(providers, {
    compiledContract: CompiledDirectoryContract,
    contractAddress: config.contract,
    privateStateId: PRIVATE_STATE_ID,
    circuitId: 'cancelOffer',
    args: [key],
    witnesses: ownerWitnesses(secret),
  });
}

export async function acceptTransfer({
  handle,
  config,
}: {
  handle: string;
  config: ProfileConfig;
}): Promise<void> {
  if (!config.contract) {
    throw new Error('Deploy the directory contract first.');
  }
  const { providers, secret } = await providersFor(config);
  await bindPrivateState(providers.privateStateProvider, config.contract, secret);
  const key = handleToBytes(handle);
  await (submitCallTx as (p: unknown, o: unknown) => Promise<unknown>)(providers, {
    compiledContract: CompiledDirectoryContract,
    contractAddress: config.contract,
    privateStateId: PRIVATE_STATE_ID,
    circuitId: 'acceptTransfer',
    args: [key],
    witnesses: ownerWitnesses(secret),
  });
}

export async function pendingOffer({
  handle,
  config,
}: {
  handle: string;
  config: ProfileConfig;
}): Promise<string | null> {
  if (!config?.contract) return null;
  const { providers } = await providersFor(config);
  const state = await providers.publicDataProvider.queryContractState(config.contract);
  if (!state) return null;
  const key = handleToBytes(handle);
  const led = ledger(state.data);
  if (!led.offers.member(key)) return null;
  return bytesToHex(led.offers.lookup(key));
}

export function receiveCode(handle: string): string {
  if (!session?.ownerKey) {
    throw new Error('Connect a wallet first.');
  }
  const secret = loadSecret(session.ownerKey);
  return bytesToHex(pureCircuits.cardOf(secret, handleToBytes(handle)));
}

export function ownsHandle(handle: string, ownerHex: string | null | undefined): boolean {
  if (!session?.ownerKey || !ownerHex) return false;
  try {
    const secret = loadSecret(session.ownerKey);
    const tag = bytesToHex(pureCircuits.cardOf(secret, handleToBytes(handle)));
    return tag === String(ownerHex).replace(/^0x/i, '').toLowerCase();
  } catch {
    return false;
  }
}

export async function listPeople(config: ProfileConfig | null | undefined) {
  if (!config?.contract) return [];
  return fetchPeopleFromIndexer({
    contract: config.contract,
    indexer: config.indexer,
  });
}

window.MidnightProfile = {
  connect,
  disconnect,
  currentSession,
  publish,
  offerTransfer,
  cancelOffer,
  acceptTransfer,
  pendingOffer,
  listPeople,
  receiveCode,
  deploy,
  ownsHandle,
  formatError,
  profileAssetBase,
};
window.dispatchEvent(new Event('midnight-profile-ready'));
