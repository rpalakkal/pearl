import {
  listStoredHardwareAccounts,
  type HardwareWalletAccountStorage,
  type StoredHardwareAccount,
} from './hardwareWalletStorage.ts';
import {
  getHardwareWalletPathIndexes,
  getHardwareWalletProviderName,
  type HardwareWalletAddress,
  type PearlNetwork,
} from './hardwareWallet.ts';

export type WalletAccount = StoredHardwareAccount & {id: string};

// The address is derived from the device public key, so it uniquely
// identifies a device key at a derivation path for the network. Keying the id by
// address (not index) lets accounts from two same-vendor devices coexist.
export function hardwareAccountId(account: {
  network: string;
  vendor: string;
  address: string;
}): string {
  return `hardware:${account.network}:${account.vendor}:${account.address}`;
}

export function enumerateHardwareAccounts(
  network: PearlNetwork,
  storage?: HardwareWalletAccountStorage
): StoredHardwareAccount[] {
  return [
    ...listStoredHardwareAccounts(network, 'ledger', storage),
    ...listStoredHardwareAccounts(network, 'trezor', storage),
  ];
}

export function buildAccountList(
  hardwareAccounts: StoredHardwareAccount[]
): WalletAccount[] {
  return hardwareAccounts.map(account => ({...account, id: hardwareAccountId(account)}));
}

// Which account to activate: the persisted choice when it still exists,
// otherwise the first remembered hardware account.
export function resolveActiveAccount(
  accounts: WalletAccount[],
  persistedId: string | null
): WalletAccount | null {
  return (
    accounts.find(account => account.id === persistedId) ??
    accounts[0] ??
    null
  );
}

const ACTIVE_ACCOUNT_KEY_PREFIX = 'pearl.activeAccount.v1';

export function activeAccountStorageKey(network: string): string {
  return `${ACTIVE_ACCOUNT_KEY_PREFIX}.${network}`;
}

interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readPersistedActiveAccountId(
  network: string,
  storage: KeyValueStorage = localStorage
): string | null {
  try {
    return storage.getItem(activeAccountStorageKey(network));
  } catch {
    return null;
  }
}

export function persistActiveAccountId(
  network: string,
  id: string,
  storage: KeyValueStorage = localStorage
): void {
  try {
    storage.setItem(activeAccountStorageKey(network), id);
  } catch (error) {
    console.warn('Failed to persist active account:', error);
  }
}

export function accountDisplayName(account: WalletAccount): string {
  const label = account.label?.trim();
  if (label) {
    return label;
  }
  return defaultHardwareAccountName(account);
}

export function defaultHardwareAccountName(account: HardwareWalletAddress): string {
  const vendorLabel = getHardwareWalletProviderName(account.vendor);
  const {accountIndex, addressIndex} = getHardwareWalletPathIndexes(
    account.path,
    account.network,
    account.vendor
  );
  return accountIndex === 0
    ? `${vendorLabel} #${addressIndex}`
    : `${vendorLabel} account ${accountIndex} · address ${addressIndex}`;
}
