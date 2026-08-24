export const CompiledDirectoryContract: unknown;
export function ledger(data: unknown): {
  records: { member(key: Uint8Array): boolean };
  offers: {
    member(key: Uint8Array): boolean;
    lookup(key: Uint8Array): Uint8Array;
  };
};
export function ownerWitnesses(secret: Uint8Array): unknown;
export const pureCircuits: {
  cardOf(secret: Uint8Array, key: Uint8Array): Uint8Array;
};
