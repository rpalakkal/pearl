import { RpcClient, RpcConfig } from '../rpc-client.ts';
import { formatAndSortTransactions } from './transaction-formatter.ts';
import { WalletRpcMethods } from './wallet-rpc-methods.ts';

class WalletService extends WalletRpcMethods {
  constructor(config: RpcConfig) {
    super(
      new RpcClient({
        rpcHost: config.rpcHost,
        rpcPort: config.rpcPort,
        rpcUser: config.rpcUser,
        rpcPassword: config.rpcPassword,
      })
    );
  }

  override async listAllTransactions() {
    const transactions = await super.listAllTransactions();
    return formatAndSortTransactions(transactions);
  }


}

export { WalletService };
