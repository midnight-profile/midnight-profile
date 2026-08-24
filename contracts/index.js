import { CompiledContract } from '@midnight-ntwrk/midnight-js-protocol/compact-js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Contract, ownerWitnesses } from './shared.js';

export {
  Contract,
  ledger,
  pureCircuits,
  ownerWitnesses,
} from './shared.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
export const zkConfigPath = path.resolve(currentDir, 'managed', 'directory');

export const CompiledDirectoryContract = CompiledContract.make(
  'DirectoryContract',
  Contract,
).pipe(
  CompiledContract.withWitnesses(ownerWitnesses(new Uint8Array(32))),
  CompiledContract.withCompiledFileAssets(zkConfigPath),
);
