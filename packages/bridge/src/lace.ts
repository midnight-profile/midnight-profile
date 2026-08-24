import { Buffer } from 'buffer';
import { Transaction } from '@midnight-ntwrk/midnight-js-protocol/ledger';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { fromHex, toHex } from '@midnight-ntwrk/midnight-js-utils';
import { asError } from './error.ts';

/** Lace / Midnight connector objects — shapes vary by wallet version. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type WalletConnector = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type WalletApi = any;

export type LaceWalletProviders = {
  label: string;
  getCoinPublicKey(): string;
  getEncryptionPublicKey(): string;
  balanceTx(tx: { serialize(): Uint8Array }): Promise<unknown>;
  submitTx(tx: { serialize(): Uint8Array; identifiers(): string[] }): Promise<string>;
};

export type WalletEndpoints = {
  proofServer: string;
  indexer: string | null;
  indexerWs: string | null;
  node: string | null;
  networkId: string | null;
};

function useNodeBuffer(): void {
  (globalThis as { Buffer: typeof Buffer }).Buffer = Buffer;
}

function pickWallet(): WalletConnector {
  const injected = window.midnight;
  if (!injected) {
    throw new Error('Install a Midnight wallet such as Lace, then reload.');
  }
  if (injected.mnLace) return injected.mnLace;
  const wallets = Object.values(injected).filter(
    (item): item is WalletConnector =>
      Boolean(item) && typeof (item as WalletConnector).connect === 'function',
  );
  if (wallets.length === 0) {
    throw new Error('No Midnight wallet is available in this browser.');
  }
  return wallets[0]!;
}

export async function connectWallet(networkId?: string): Promise<{
  connector: WalletConnector;
  api: WalletApi;
}> {
  useNodeBuffer();
  const connector = pickWallet();
  let api: WalletApi;
  if (typeof connector.connect === 'function') {
    api = await connector.connect(networkId);
  } else if (typeof connector.enable === 'function') {
    api = await connector.enable();
  } else {
    throw new Error('This wallet does not speak the Midnight DApp connector API.');
  }
  return { connector, api };
}

function shorten(value: unknown): string {
  const text = String(value || '');
  if (text.length < 16) return text;
  return `${text.slice(0, 6)}…${text.slice(-4)}`;
}

export async function laceProviders(api: WalletApi): Promise<LaceWalletProviders> {
  useNodeBuffer();
  if (typeof api.hintUsage === 'function') {
    await api.hintUsage([
      'getShieldedAddresses',
      'getUnshieldedAddress',
      'balanceUnsealedTransaction',
      'submitTransaction',
      'getConfiguration',
    ]).catch(() => {});
  }
  const keys = await api.getShieldedAddresses();
  let label: string = keys.shieldedCoinPublicKey;
  try {
    const unshielded = await api.getUnshieldedAddress?.();
    if (unshielded?.unshieldedAddress) label = unshielded.unshieldedAddress;
  } catch {
    // shielded key is enough to show that a wallet is connected
  }
  return {
    label: shorten(label),
    getCoinPublicKey() {
      return keys.shieldedCoinPublicKey;
    },
    getEncryptionPublicKey() {
      return keys.shieldedEncryptionPublicKey;
    },
    async balanceTx(tx) {
      try {
        const hex = toHex(tx.serialize());
        const balanced = await api.balanceUnsealedTransaction(hex);
        if (!balanced?.tx) {
          throw new Error('Wallet did not return a balanced transaction.');
        }
        return Transaction.deserialize(
          'signature',
          'proof',
          'binding',
          Uint8Array.from(fromHex(balanced.tx)),
        );
      } catch (err) {
        throw asError(err, 'Wallet failed to balance the transaction.');
      }
    },
    async submitTx(tx) {
      try {
        await api.submitTransaction(toHex(tx.serialize()));
        return tx.identifiers()[0]!;
      } catch (err) {
        throw asError(err, 'Wallet failed to submit the transaction.');
      }
    },
  };
}

function emptyToNull(value: unknown): string | null {
  if (value == null) return null;
  const text = String(value).trim().replace(/\/$/, '');
  return text || null;
}

/** Page-side fetches may use indexer + proof server. Never the substrate node (Blockfrost CORS). */
export function isBrowserIndexerUrl(url: unknown): boolean {
  const text = String(url || '').trim().toLowerCase();
  if (!text) return false;
  if (text.includes('blockfrost') || text.includes('iog.io')) return false;
  if (/(^|[/.])rpc([/.]|$)/.test(text) && !text.includes('indexer')) return false;
  return text.includes('indexer') || text.includes('graphql') || text.includes('/api/');
}

function proofServerFromConfig(cfg: Record<string, unknown> | null): string | null {
  if (!cfg || typeof cfg !== 'object') return null;
  return emptyToNull(
    cfg.proverServerUri ||
      cfg.proofServerUri ||
      cfg.proofServer ||
      cfg.proverServer ||
      cfg.provingServerUri,
  );
}

async function configFromMethod(
  host: { [method: string]: unknown } | null | undefined,
  method: string,
): Promise<Record<string, unknown> | null> {
  if (!host || typeof host[method] !== 'function') return null;
  const cfg = await (host[method] as () => Promise<unknown>)();
  return cfg && typeof cfg === 'object' ? (cfg as Record<string, unknown>) : null;
}

async function configsFromWallet(
  api: WalletApi,
  connector?: WalletConnector | null,
): Promise<Record<string, unknown>[]> {
  const configs: Record<string, unknown>[] = [];
  for (const host of [api, connector]) {
    const fromGet = await configFromMethod(host as { [k: string]: unknown }, 'getConfiguration');
    const fromService = await configFromMethod(host as { [k: string]: unknown }, 'serviceUriConfig');
    if (fromGet) configs.push(fromGet);
    if (fromService) configs.push(fromService);
  }
  return configs;
}

export async function walletEndpoints(
  api: WalletApi,
  connector?: WalletConnector | null,
): Promise<WalletEndpoints> {
  const configs = await configsFromWallet(api, connector);
  let proofServer: string | null = null;
  let indexer: string | null = null;
  let indexerWs: string | null = null;
  let node: string | null = null;
  let networkId: string | null = null;
  for (const cfg of configs) {
    proofServer ||= proofServerFromConfig(cfg);
    const candidate = emptyToNull(cfg.indexerUri || cfg.indexer);
    if (!indexer && candidate && isBrowserIndexerUrl(candidate)) {
      indexer = candidate;
    }
    indexerWs ||= emptyToNull(cfg.indexerWsUri || cfg.indexerWS || cfg.indexerWs);
    // Kept for diagnostics only — the browser must not fetch this (Lace/CORS).
    node ||= emptyToNull(cfg.substrateNodeUri || cfg.node);
    networkId ||= emptyToNull(cfg.networkId);
  }
  if (!proofServer) {
    throw new Error(
      'This wallet did not provide a proof server. Set one in Lace (Midnight settings).',
    );
  }
  return { proofServer, indexer, indexerWs, node, networkId };
}

export async function proofUrlFromWallet(
  api: WalletApi,
  connector?: WalletConnector | null,
): Promise<string> {
  return (await walletEndpoints(api, connector)).proofServer;
}

export async function proofProviderFromWallet(
  { api, connector }: { api: WalletApi; connector?: WalletConnector | null },
  zkConfigProvider: unknown,
): Promise<ReturnType<typeof httpClientProofProvider>> {
  const url = await proofUrlFromWallet(api, connector);
  return httpClientProofProvider(url, zkConfigProvider as never);
}

export function memoryPrivateState<T>(initial?: T) {
  const record = new Map<string, T>();
  const signingKeys = new Map<string, unknown>();
  let contractAddress: string | null = null;
  const scoped = (key: string) => {
    if (!contractAddress) {
      throw new Error('Contract address not set.');
    }
    return `${contractAddress}:${key}`;
  };
  return {
    setContractAddress(address: string) {
      contractAddress = address;
    },
    set(key: string, state: T) {
      record.set(scoped(key), state);
      return Promise.resolve();
    },
    get(key: string) {
      return Promise.resolve(record.get(scoped(key)) ?? initial ?? null);
    },
    remove(key: string) {
      record.delete(scoped(key));
      return Promise.resolve();
    },
    clear() {
      record.clear();
      return Promise.resolve();
    },
    setSigningKey(address: string, signingKey: unknown) {
      signingKeys.set(address, signingKey);
      return Promise.resolve();
    },
    getSigningKey(address: string) {
      return Promise.resolve(signingKeys.get(address) ?? null);
    },
    removeSigningKey(address: string) {
      signingKeys.delete(address);
      return Promise.resolve();
    },
    clearSigningKeys() {
      signingKeys.clear();
      return Promise.resolve();
    },
  };
}
