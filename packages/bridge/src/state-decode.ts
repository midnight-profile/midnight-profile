import { ContractState } from '@midnight-ntwrk/compact-runtime';
import { ledger } from '../../../contracts/managed/directory/contract/index.js';
import { bytesToHandle, bytesToHex, hexToBytes } from './handle.ts';

export type WireProfile = {
  handle: string;
  name: string;
  bio: string;
  picture: string | null;
  links: string;
  owner: string;
};

export function profilesFromStateHex(hex: string): WireProfile[] {
  const state = ContractState.deserialize(hexToBytes(hex));
  const led = ledger(state.data);
  const people: WireProfile[] = [];
  for (const [, rec] of led.records) {
    people.push({
      handle: bytesToHandle(rec.handle),
      name: rec.name,
      bio: rec.bio,
      picture: rec.picture || null,
      links: rec.links || '{}',
      owner: bytesToHex(rec.owner),
    });
  }
  people.sort((a, b) => a.handle.localeCompare(b.handle));
  return people;
}
