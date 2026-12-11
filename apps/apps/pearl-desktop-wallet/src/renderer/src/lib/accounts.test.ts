import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
  accountDisplayName,
  activeAccountStorageKey,
  buildAccountList,
  enumerateHardwareAccounts,
  hardwareAccountId,
  persistActiveAccountId,
  readPersistedActiveAccountId,
  resolveActiveAccount,
} from './accounts.ts';
import {account as ledgerFixture, mainnetAddress, trezorAccount} from './hardwareWalletTestFixtures.ts';
import {
  renameStoredHardwareAccount,
  saveStoredHardwareAccount,
  type HardwareWalletAccountStorage,
} from './hardwareWalletStorage.ts';

function makeFakeStorage(): HardwareWalletAccountStorage & {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
} {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

test('account ids are stable and self-describing', () => {
  assert.equal(hardwareAccountId(ledgerFixture), `hardware:mainnet:ledger:${mainnetAddress}`);
});

test('buildAccountList gives remembered hardware accounts their stable ids', () => {
  const accounts = buildAccountList([ledgerFixture, trezorAccount]);
  assert.deepEqual(
    accounts.map(a => a.id),
    [
      `hardware:mainnet:ledger:${mainnetAddress}`,
      `hardware:mainnet:trezor:${mainnetAddress}`,
    ]
  );
  assert.equal(accounts[0].address, ledgerFixture.address);
});

test('enumerateHardwareAccounts reads both vendors from storage', () => {
  const storage = makeFakeStorage();
  saveStoredHardwareAccount(ledgerFixture, storage);
  saveStoredHardwareAccount(trezorAccount, storage);

  const accounts = enumerateHardwareAccounts('mainnet', storage);
  assert.deepEqual(
    accounts.map(a => a.vendor),
    ['ledger', 'trezor']
  );
  assert.equal(enumerateHardwareAccounts('testnet', storage).length, 0);
});

test('account selection falls back to hardware when an old software id was saved', () => {
  const accounts = buildAccountList([ledgerFixture, trezorAccount]);
  const ledgerId = hardwareAccountId(ledgerFixture);
  const trezorId = hardwareAccountId(trezorAccount);

  assert.equal(resolveActiveAccount(accounts, trezorId)?.id, trezorId);
  assert.equal(resolveActiveAccount(accounts, 'software:previous-wallet')?.id, ledgerId);
  assert.equal(resolveActiveAccount(accounts.slice(1), ledgerId)?.id, trezorId);
  assert.equal(resolveActiveAccount([], ledgerId), null);
});

test('active account persistence is scoped per network', () => {
  const storage = makeFakeStorage();
  persistActiveAccountId('mainnet', hardwareAccountId(ledgerFixture), storage);
  persistActiveAccountId('testnet', 'hardware:testnet:ledger:0', storage);

  assert.equal(readPersistedActiveAccountId('mainnet', storage), hardwareAccountId(ledgerFixture));
  assert.equal(readPersistedActiveAccountId('testnet', storage), 'hardware:testnet:ledger:0');
  assert.equal(activeAccountStorageKey('mainnet'), 'pearl.activeAccount.v1.mainnet');
});

test('accountDisplayName prefers a user-given label', () => {
  const [hardware] = buildAccountList([ledgerFixture]);
  assert.equal(accountDisplayName(hardware), 'Ledger #0');

  const [named] = buildAccountList([{...ledgerFixture, label: 'Cold Ledger'}]);
  assert.equal(accountDisplayName(named), 'Cold Ledger');
  const [blankLabel] = buildAccountList([{...ledgerFixture, label: '   '}]);
  assert.equal(accountDisplayName(blankLabel), 'Ledger #0');
});

test('renamed hardware accounts surface their label after a storage round-trip', () => {
  const storage = makeFakeStorage();
  saveStoredHardwareAccount(ledgerFixture, storage);
  renameStoredHardwareAccount('mainnet', 'ledger', ledgerFixture.address, 'Vault', storage);

  const [stored] = enumerateHardwareAccounts('mainnet', storage);
  assert.equal(stored?.label, 'Vault');
  assert.equal(hardwareAccountId(stored), hardwareAccountId(ledgerFixture));
});
