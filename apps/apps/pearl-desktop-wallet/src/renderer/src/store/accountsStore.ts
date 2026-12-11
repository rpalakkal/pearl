import {create} from 'zustand';
import {
  buildAccountList,
  enumerateHardwareAccounts,
  persistActiveAccountId,
  readPersistedActiveAccountId,
  resolveActiveAccount,
  type WalletAccount,
} from '../lib/accounts';
import {normalizePearlNetwork, type PearlNetwork} from '../lib/hardwareWallet';

interface AccountsState {
  accounts: WalletAccount[];
  // False until the first refreshAccounts completes, so empty-state UI can
  // tell "not enumerated yet" from "genuinely no accounts".
  accountsLoaded: boolean;
  activeAccountId: string | null;
  network: PearlNetwork;
  refreshAccounts: () => Promise<WalletAccount[]>;
  setActiveAccount: (id: string) => void;
  activateInitialAccount: () => Promise<WalletAccount | null>;
  clearActiveAccount: () => void;
}

export const useAccountsStore = create<AccountsState>()((set, get) => ({
  accounts: [],
  accountsLoaded: false,
  activeAccountId: null,
  network: 'mainnet',

  async refreshAccounts() {
    let network: PearlNetwork = get().network;
    try {
      const info = await window.appBridge.manager.getNetworkInfo();
      network = normalizePearlNetwork(info.currentNetwork);
    } catch {
      // keep the previous network on lookup failure
    }

    const accounts = buildAccountList(enumerateHardwareAccounts(network));
    set({accounts, network, accountsLoaded: true});
    return accounts;
  },

  // Boot/unlock path: pick the persisted (or fallback) account and activate
  // it. Returns the activated account so callers can route accordingly.
  async activateInitialAccount() {
    const accounts = await get().refreshAccounts();
    const account = resolveActiveAccount(
      accounts,
      readPersistedActiveAccountId(get().network)
    );
    if (account) {
      get().setActiveAccount(account.id);
    } else {
      get().clearActiveAccount();
    }
    return account;
  },

  setActiveAccount(id: string) {
    const {accounts, network} = get();
    if (accounts.some(account => account.id === id)) {
      persistActiveAccountId(network, id);
      set({activeAccountId: id});
    }
  },

  clearActiveAccount() {
    set({activeAccountId: null});
  },
}));

// The active account object (or null before enumeration / with no accounts).
export function useActiveAccount(): WalletAccount | null {
  return useAccountsStore(
    state => state.accounts.find(account => account.id === state.activeAccountId) ?? null
  );
}
