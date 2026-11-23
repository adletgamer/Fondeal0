import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  nativeToScVal,
  rpc,
  scValToNative,
  TransactionBuilder,
} from '@stellar/stellar-sdk';
import { getNetworkConfig } from './config';
import { SIMULATION_SOURCE } from './simulation-source';

/** Read-only ABI v2 score marker. Old contracts lack this method and must go to manual review. */
export class ScoreClient {
  private readonly server: rpc.Server;
  private readonly contract: Contract;
  private readonly passphrase: string;

  constructor(contractId?: string, transport?: { rpcUrl: string; networkPassphrase: string }) {
    const config = getNetworkConfig();
    const id = contractId ?? config.scoreContractId;
    if (!id) throw new Error('Score contract ID is required');
    const rpcUrl = transport?.rpcUrl ?? config.sorobanRpcUrl;
    this.server = new rpc.Server(rpcUrl, { allowHttp: rpcUrl.startsWith('http://') });
    this.contract = new Contract(id);
    this.passphrase = transport?.networkPassphrase ?? config.networkPassphrase;
  }

  async wasLoanReported(escrowContractId: string, loanId: string): Promise<boolean> {
    const tx = new TransactionBuilder(new Account(SIMULATION_SOURCE, '0'), {
      fee: BASE_FEE,
      networkPassphrase: this.passphrase,
    })
      .addOperation(
        this.contract.call(
          'was_loan_reported',
          new Address(escrowContractId).toScVal(),
          nativeToScVal(BigInt(loanId), { type: 'u64' }),
        ),
      )
      .setTimeout(30)
      .build();
    const result = await this.server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(result)) throw new Error('Score marker unavailable');
    if (!result.result?.retval) throw new Error('Score marker missing');
    return scValToNative(result.result.retval) === true;
  }
}
