import {ipcMain} from 'electron';
import {ManagerService} from '../services/manager-service';
import {BlockbookClient} from '../clients/blockbook-client';
import {HardwareWalletService} from '../services/hardware-wallet-service/hardware-wallet-service.ts';
import type {
  HardwareWalletAccountRequest,
  HardwareWalletBroadcastRequest,
  HardwareWalletTransactionsRequest,
} from '../../types/app-bridge.ts';

function registerWalletIpc(ms: ManagerService) {
  ipcMain.handle(
    'wallet-rescan-address',
    async (_event, address: string, startHeight: number = 0, publicKey?: string) =>
      (await ms.ensureChainHost()).rescanAddress(address, startHeight, publicKey)
  );
  ipcMain.handle('wallet-rescan-status', (_event, address: string) => {
    const service = ms.getWalletServiceIfRunning();
    if (!service) {
      throw new Error('Chain host is not running');
    }
    return service.getRescanStatus(address);
  });
  ipcMain.handle(
    'wallet-estimate-fee',
    (_event, numBlocks: number, network?: 'mainnet' | 'testnet') =>
      BlockbookClient.estimateFee(numBlocks, network)
  );
  // Hardware balances and broadcasting use the shared Oyster chain host.
  ipcMain.handle(
    'hardware-wallet-get-balance',
    async (_event, request: HardwareWalletAccountRequest) =>
      HardwareWalletService.getBalance(request, await ms.ensureChainHost())
  );
  // History is indexer-first and must not force a chain-host startup; the
  // local wallet (when one runs) is only its fallback.
  ipcMain.handle(
    'hardware-wallet-get-transactions',
    (_event, request: HardwareWalletTransactionsRequest) =>
      HardwareWalletService.getTransactions(request, ms.getWalletServiceIfRunning())
  );
  ipcMain.handle(
    'hardware-wallet-broadcast-transaction',
    async (_event, request: HardwareWalletBroadcastRequest) =>
      HardwareWalletService.broadcastTransaction(request, await ms.ensureChainHost())
  );
}

export {registerWalletIpc};
