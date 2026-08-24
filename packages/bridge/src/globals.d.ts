/** Browser globals used by the Lace bridge and Pages shell. */
export {};

type MidnightWalletConnector = {
  connect?: (networkId?: string) => Promise<MidnightWalletApi>;
  enable?: () => Promise<MidnightWalletApi>;
  getConfiguration?: () => Promise<Record<string, unknown>>;
  serviceUriConfig?: () => Promise<Record<string, unknown>>;
};

type MidnightWalletApi = {
  hintUsage?: (methods: string[]) => Promise<unknown>;
  getShieldedAddresses: () => Promise<{
    shieldedCoinPublicKey: string;
    shieldedEncryptionPublicKey: string;
  }>;
  getUnshieldedAddress?: () => Promise<{ unshieldedAddress?: string } | null>;
  balanceUnsealedTransaction: (hex: string) => Promise<{ tx?: string } | null>;
  submitTransaction: (hex: string) => Promise<unknown>;
  getConfiguration?: () => Promise<Record<string, unknown>>;
  serviceUriConfig?: () => Promise<Record<string, unknown>>;
  getProvingProvider?: () => Promise<unknown>;
};

declare global {
  interface Window {
    __PROFILE_BASE__?: string;
    __profileSetupWizardReady?: boolean;
    MidnightProfile?: Record<string, unknown>;
    midnight?: Record<string, MidnightWalletConnector> & {
      mnLace?: MidnightWalletConnector;
    };
  }
}
