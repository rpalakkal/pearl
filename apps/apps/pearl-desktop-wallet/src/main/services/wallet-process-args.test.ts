import assert from 'node:assert/strict';
import test from 'node:test';
import {buildWalletArgs} from './wallet-process-args.ts';

const configFilePath = '/wallet-data/rpc.conf';
const baseConfig = {
  dataDir: '/wallet-data',
};

test('builds mainnet arguments without pinning a peer', () => {
  assert.deepEqual(buildWalletArgs(baseConfig, {rpcPort: 8335, walletFlag: ''}, configFilePath), [
    '--usespv',
    '--appdata=/wallet-data',
    `--configfile=${configFilePath}`,
    '--rpclisten=127.0.0.1:8335',
    '--noservertls',
  ]);
});

test('inserts the testnet wallet flag immediately after SPV mode', () => {
  assert.deepEqual(buildWalletArgs(baseConfig, {rpcPort: 8335, walletFlag: '--testnet2'}, configFilePath), [
    '--usespv',
    '--testnet2',
    '--appdata=/wallet-data',
    `--configfile=${configFilePath}`,
    '--rpclisten=127.0.0.1:8335',
    '--noservertls',
  ]);
});

test('adds only a complete custom peer', () => {
  const networkConfig = {rpcPort: 8335, walletFlag: ''};

  assert.deepEqual(
    buildWalletArgs(
      {...baseConfig, peerAddress: 'node.example.com', peerPort: 44108},
      networkConfig,
      configFilePath
    ),
    [
      '--usespv',
      '--appdata=/wallet-data',
      `--configfile=${configFilePath}`,
      '--rpclisten=127.0.0.1:8335',
      '--noservertls',
      '--addpeer=node.example.com:44108',
    ]
  );

  assert.equal(
    buildWalletArgs({...baseConfig, peerAddress: 'node.example.com'}, networkConfig, configFilePath).some(arg =>
      arg.startsWith('--addpeer=')
    ),
    false
  );
  assert.equal(
    buildWalletArgs({...baseConfig, peerPort: 44108}, networkConfig, configFilePath).some(arg =>
      arg.startsWith('--addpeer=')
    ),
    false
  );
});
