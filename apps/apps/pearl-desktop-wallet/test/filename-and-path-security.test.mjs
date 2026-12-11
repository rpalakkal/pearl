import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { loadSource } from './load-source.mjs';

const load = loadSource();
const { isValidFilename, displayToFs, fsToDisplay } = load('src/utils/filename-utils.ts');
const { assertPathContained, resolveWalletDataDir } = load('src/main/services/wallet-paths.ts');

test('isValidFilename accepts safe cross-platform names and rejects traversal, colons, separators, controls, and reserved names', () => {
  const valid = [
    'My Wallet',
    'wallet-1',
    'savings_2026',
    'wallet.v2',
    '.hidden-wallet',
    '日本語ウォレット',
    'a'.repeat(255),
  ];
  for (const name of valid) {
    assert.equal(isValidFilename(name), true, `expected valid: ${JSON.stringify(name)}`);
  }

  const invalid = [
    '',
    ' ',
    '   ',
    '.',
    '..',
    ' .. ',
    ' leading',
    'trailing ',
    'trailing.',
    '...',
    '..:..:target',
    'a:b',
    'C:foo',
    'a/b',
    '/etc/passwd',
    '../escape',
    'a\\b',
    '..\\escape',
    '\\\\server\\share',
    'bad<name',
    'bad>name',
    'bad"name',
    'bad|name',
    'bad?name',
    'bad*name',
    'nul\0byte',
    'line\nbreak',
    'carriage\rreturn',
    'tab\tchar',
    'ctrl\x1fchar',
    'del\x7fchar',
    'CON',
    'con',
    'CON.txt',
    'PRN',
    'AUX',
    'NUL',
    'nul.db',
    'COM1',
    'com9.wallet',
    'LPT1',
    'lpt9.backup',
    'a'.repeat(256),
  ];
  for (const name of invalid) {
    assert.equal(isValidFilename(name), false, `expected invalid: ${JSON.stringify(name)}`);
  }
});

test('displayToFs and fsToDisplay forbid colons and separators with no POSIX translation', () => {
  assert.equal(displayToFs('My Wallet'), 'My Wallet');
  assert.equal(displayToFs('  My Wallet  '), 'My Wallet');
  assert.equal(fsToDisplay('My Wallet'), 'My Wallet');

  for (const bad of ['..', '.', ' .. ', '..:..:target', 'foo:bar', 'foo/bar', 'foo\\bar', 'CON', 'a\0b']) {
    assert.throws(() => displayToFs(bad), /filename/i, `displayToFs should throw for ${JSON.stringify(bad)}`);
  }
  for (const bad of ['', '.', '..', '..:..:target', 'foo:bar', 'foo/bar', 'foo\\bar']) {
    assert.throws(() => fsToDisplay(bad), /filename/i, `fsToDisplay should throw for ${JSON.stringify(bad)}`);
  }
});

test('assertPathContained and resolveWalletDataDir enforce strict containment inside baseDir', () => {
  const baseDir = path.join(os.tmpdir(), 'pearl-base-wallets');

  assert.equal(
    assertPathContained(baseDir, path.join(baseDir, 'wallet1')),
    path.resolve(baseDir, 'wallet1')
  );
  assert.equal(
    resolveWalletDataDir(baseDir, 'wallet1'),
    path.resolve(baseDir, 'wallet1')
  );

  assert.throws(() => assertPathContained(baseDir, baseDir), /escapes/i);
  assert.throws(() => assertPathContained(baseDir, path.join(baseDir, '..')), /escapes/i);
  assert.throws(() => assertPathContained(baseDir, `${baseDir}-sibling`), /escapes/i);
  assert.throws(() => assertPathContained(baseDir, path.join(baseDir, '..', 'outside')), /escapes/i);

  for (const badName of ['.', '..', ' .. ', '..:..:target', '../outside', 'a/b', 'a\\b', 'CON', 'x\0y']) {
    assert.throws(() => resolveWalletDataDir(baseDir, badName), /Invalid wallet name/i);
  }
});

test('ManagerService refuses to start Oyster from a symlinked chain host directory', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pearl-mgr-sec-'));
  const baseDir = path.join(root, 'wallet-data');
  const outsideTarget = path.join(root, 'outside-target');
  fs.mkdirSync(baseDir);
  fs.mkdirSync(outsideTarget);

  let walletProcessConstructed = 0;
  const {ManagerService} = loadSource({
    './wallet-service/wallet-service.ts': {WalletService: class {}},
    './wallet-process.ts': {
      WalletProcess: class {
        constructor() {
          walletProcessConstructed++;
        }
      },
    },
    '../config/app-lock': {getStatus: () => 'unlocked'},
  })('src/main/services/manager-service.ts');

  try {
    fs.symlinkSync(outsideTarget, path.join(baseDir, '.chain-host'));
    const manager = new ManagerService(baseDir);
    await assert.rejects(() => manager.ensureChainHost(), /symbolic link/i);
    assert.equal(walletProcessConstructed, 0);
    assert.deepEqual(fs.readdirSync(outsideTarget), []);
  } finally {
    fs.rmSync(root, {recursive: true, force: true});
  }
});

test('WalletProcess refuses rmSync/unlinkSync/write outside baseWalletDir', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pearl-wp-sec-'));
  const baseDir = path.join(root, 'wallet-data');
  const outsideDir = path.join(root, 'outside');
  const outsideNetworkDir = path.join(outsideDir, 'mainnet');
  const outsideDb = path.join(outsideDir, 'wallet.db');
  fs.mkdirSync(baseDir, { recursive: true });
  fs.mkdirSync(outsideNetworkDir, { recursive: true });
  fs.writeFileSync(path.join(outsideNetworkDir, 'keep.txt'), 'intact');
  fs.writeFileSync(outsideDb, 'intact-db');

  let spawnCalls = 0;
  const { WalletProcess } = loadSource({
    child_process: {
      spawn: () => {
        spawnCalls++;
        throw new Error('should not spawn');
      },
    },
    electron: { app: { isPackaged: false } },
    '../config/network-config': {
      getCurrentNetworkConfig: () => ({ rpcPort: 8335, walletFlag: '', dataSubdir: 'mainnet' }),
    },
    './wallet-service/wallet-service': {},
  })('src/main/services/wallet-process.ts');

  try {
    const wp = new WalletProcess(
      {
        baseWalletDir: baseDir,
        dataDir: outsideDir,
        rpcUser: 'abcd',
        rpcPassword: 'ef01',
      },
      { getBalance: async () => 0, stopDaemon: async () => {} }
    );
    wp.getBinaryPath = () => '/fake/oyster';
    wp.killExistingWalletProcesses = async () => {};

    const createRes = await wp.createChainHostWallet('pass');
    assert.equal(createRes.success, false);
    assert.match(createRes.error, /escapes/i);

    await assert.rejects(() => wp.start(), /escapes/i);

    assert.equal(spawnCalls, 0);
    assert.equal(fs.readFileSync(path.join(outsideNetworkDir, 'keep.txt'), 'utf8'), 'intact');
    assert.equal(fs.readFileSync(outsideDb, 'utf8'), 'intact-db');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
