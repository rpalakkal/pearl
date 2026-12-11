import assert from 'node:assert/strict';
import {test} from 'node:test';

import {loadSource} from './load-source.mjs';

test('desktop bridge exposes hardware operations and uses the shared chain host', async () => {
  const handlers = new Map();
  let bridge;
  const service = {rescanAddress: (address, height) => ({address, height})};
  const manager = {
    ensureChainHost: async () => service,
    getWalletServiceIfRunning: () => service,
  };
  const load = loadSource({
    electron: {
      ipcMain: {handle: (channel, handler) => handlers.set(channel, handler)},
      ipcRenderer: {invoke: (channel, ...args) => handlers.get(channel)({}, ...args)},
      contextBridge: {exposeInMainWorld: (_key, value) => {bridge = value;}},
    },
    '../services/hardware-wallet-service/hardware-wallet-service.ts': {
      HardwareWalletService: {
        getBalance: (request, backend) => ({request, backend}),
        broadcastTransaction: (request, backend) => ({request, backend}),
      },
    },
  });
  load('src/main/ipc/register-manager-ipc.ts').registerManagerIpc(manager);
  load('src/main/ipc/register-wallet-ipc.ts').registerWalletIpc(manager);
  load('src/preload/index.ts');

  for (const channel of ['select-wallet', 'wallet-create', 'wallet-import', 'wallet-send-from-default-account']) {
    assert.equal(handlers.has(channel), false);
  }
  assert.equal(bridge.manager.create, undefined);
  assert.equal(bridge.manager.import, undefined);
  assert.equal(bridge.wallet.sendFromDefaultAccount, undefined);

  const request = {address: 'hardware-address'};
  assert.deepEqual(await bridge.hardwareWallet.getBalance(request), {request, backend: service});
  assert.deepEqual(await bridge.hardwareWallet.broadcastTransaction(request), {request, backend: service});
  assert.deepEqual(await bridge.wallet.rescanAddress(request.address, 100), {address: request.address, height: 100});
});
