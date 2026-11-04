import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  rpc,
  scValToNative,
  TransactionBuilder,
} from '@stellar/stellar-sdk';
import { getNetworkConfig } from './config';
import { SIMULATION_SOURCE } from './simulation-source';

/** Read-only SAC balance; never combines with the application's test ledger. */
export class TokenClient {
  private readonly server: rpc.Server;
  private readonly contract: Contract;
  private readonly passphrase: string;

  constructor(tokenContractId?: string, transport?: { rpcUrl: string; networkPassphrase: string }) {
    const config = getNetworkConfig();
    const id = tokenContractId ?? config.usdcSacAddress;
    if (!id) throw new Error('Token contract ID is required');
    const rpcUrl = transport?.rpcUrl ?? config.sorobanRpcUrl;
    this.server = new rpc.Server(rpcUrl, { allowHttp: rpcUrl.startsWith('http://') });
    this.contract = new Contract(id);
    this.passphrase = transport?.networkPassphrase ?? config.networkPassphrase;
  }

  async balance(address: string): Promise<string> {
    const tx = new TransactionBuilder(new Account(SIMULATION_SOURCE, '0'), {
      fee: BASE_FEE,
      networkPassphrase: this.passphrase,
    })
      .addOperation(this.contract.call('balance', new Address(address).toScVal()))
      .setTimeout(30)
      .build();
    const result = await this.server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(result) || !result.result?.retval)
      throw new Error('Token balance unavailable');
    return String(scValToNative(result.result.retval));
  }
}
