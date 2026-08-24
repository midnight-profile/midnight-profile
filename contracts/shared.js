export {
  Contract,
  ledger,
  pureCircuits,
} from './managed/directory/contract/index.js';

export function ownerWitnesses(secret) {
  return {
    ownerSecret(context) {
      const state = context.privateState?.secret ? context.privateState : { secret };
      return [state, state.secret];
    },
  };
}
