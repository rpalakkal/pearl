import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';

import {loadSource} from './load-source.mjs';

test('hardware requests reuse the chain host across accounts and reset preserves wallet files', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pearl-chain-host-'));
  const softwareDir = path.join(root, 'legacy', 'mainnet');
  const chainDir = path.join(root, '.chain-host', 'mainnet');
  fs.mkdirSync(softwareDir, {recursive: true});
  fs.mkdirSync(chainDir, {recursive: true});
  fs.writeFileSync(path.join(softwareDir, 'wallet.db'), 'software database');
  fs.writeFileSync(path.join(chainDir, 'wallet.db'), 'chain host database');
  fs.writeFileSync(path.join(chainDir, 'block_headers.bin'), 'cached headers');

  let startCalls = 0;
  let stopCalls = 0;
  let archived = false;
  let status = 'unlocked';
  const {ManagerService} = loadSource({
    './wallet-service/wallet-service.ts': {WalletService: class {}},
    './wallet-process.ts': {
      WalletProcess: class {
        running = false;
        isRunning() {return this.running;}
        isStopping() {return false;}
        async start() {
          startCalls++;
          this.running = true;
          return {success: true};
        }
        async stop() {
          stopCalls++;
          this.running = false;
        }
      },
    },
    '../config/app-lock': {
      getStatus: () => status,
      lock: () => {status = 'locked';},
      archiveVaultForReset: () => {archived = true;},
    },
    '../config/peer-settings': {getCustomPeer: () => null},
  })('src/main/services/manager-service.ts');

  try {
    const manager = new ManagerService(root);
    const [first, second] = await Promise.all([manager.ensureChainHost(), manager.ensureChainHost()]);
    assert.equal(first, second);
    assert.equal(await manager.ensureChainHost(), first);
    assert.equal(startCalls, 1);
    assert.equal(stopCalls, 0);

    await manager.resetApp();
    assert.equal(stopCalls, 1);
    assert.equal(archived, true);
    assert.equal(manager.getWalletServiceIfRunning(), null);
    await assert.rejects(() => manager.ensureChainHost(), /Unlock the app/);
    assert.equal(fs.readFileSync(path.join(softwareDir, 'wallet.db'), 'utf8'), 'software database');
    assert.equal(fs.readFileSync(path.join(chainDir, 'wallet.db'), 'utf8'), 'chain host database');
    assert.equal(fs.readFileSync(path.join(chainDir, 'block_headers.bin'), 'utf8'), 'cached headers');
  } finally {
    fs.rmSync(root, {recursive: true, force: true});
  }
});
