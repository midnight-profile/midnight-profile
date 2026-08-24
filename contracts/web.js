import { CompiledContract } from '@midnight-ntwrk/midnight-js-protocol/compact-js';
import { Contract, ownerWitnesses } from './shared.js';

export {
  Contract,
  ledger,
  pureCircuits,
  ownerWitnesses,
} from './shared.js';

export const CompiledDirectoryContract = CompiledContract.make(
  'DirectoryContract',
  Contract,
).pipe(
  CompiledContract.withWitnesses(ownerWitnesses(new Uint8Array(32))),
  CompiledContract.withCompiledFileAssets('zk'),
);
