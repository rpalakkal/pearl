import {contextBridge, ipcRenderer} from 'electron';
import {
  AppBridge,
  AppLockApi,
  ContactsApi,
  SendHistoryApi,
  HardwareWalletApi,
  Ipc,
  WindowApi,
  WalletApi,
  ManagerApi,
  SyncApi,
  UpdateApi,
  UpdateStatus,
} from '../types/app-bridge';

const windowIpc: Ipc<WindowApi> = {
  getVersion: () => ipcRenderer.invoke('app-version'),
  minimizeWindow: () => ipcRenderer.invoke('window-minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window-maximize'),
  closeWindow: () => ipcRenderer.invoke('window-close'),
  isMaximized: () => ipcRenderer.invoke('window-is-maximized'),
  showMessageBox: options => ipcRenderer.invoke('show-message-box', options),
  showOpenDialog: options => ipcRenderer.invoke('show-open-dialog', options),
  showSaveDialog: options => ipcRenderer.invoke('show-save-dialog', options),
  relaunch: () => ipcRenderer.invoke('app-relaunch'),
};

const walletIpc: Ipc<WalletApi> = {
  estimateFee: (numBlocks, network) =>
    ipcRenderer.invoke('wallet-estimate-fee', numBlocks, network),
  rescanAddress: (address, startHeight, publicKey) =>
    ipcRenderer.invoke('wallet-rescan-address', address, startHeight, publicKey),
  getRescanStatus: address => ipcRenderer.invoke('wallet-rescan-status', address),
};

const hardwareWalletIpc: Ipc<HardwareWalletApi> = {
  getBalance: request =>
    ipcRenderer.invoke('hardware-wallet-get-balance', request),
  getTransactions: request =>
    ipcRenderer.invoke('hardware-wallet-get-transactions', request),
  broadcastTransaction: request =>
    ipcRenderer.invoke('hardware-wallet-broadcast-transaction', request),
};

const contactsIpc: Ipc<ContactsApi> = {
  list: () => ipcRenderer.invoke('contacts-list'),
  add: (name, address, extras) => ipcRenderer.invoke('contacts-add', name, address, extras),
  update: (id, updates) => ipcRenderer.invoke('contacts-update', id, updates),
  remove: id => ipcRenderer.invoke('contacts-remove', id),
};

const sendHistoryIpc: Ipc<SendHistoryApi> = {
  getRecipientStatus: (address, network) =>
    ipcRenderer.invoke('send-history-recipient-status', address, network),
};

const appLockIpc: Ipc<AppLockApi> = {
  getStatus: () => ipcRenderer.invoke('app-lock-status'),
  setup: password => ipcRenderer.invoke('app-lock-setup', password),
  unlock: password => ipcRenderer.invoke('app-lock-unlock', password),
  lock: options => ipcRenderer.invoke('app-lock-lock', options),
  changePassword: (current, next) => ipcRenderer.invoke('app-lock-change-password', current, next),
  reset: () => ipcRenderer.invoke('app-lock-reset'),
};

const managerIpc: Ipc<ManagerApi> = {
  getNetworkInfo: () => ipcRenderer.invoke('get-network-info'),
  setNetwork: network => ipcRenderer.invoke('set-network', network),
  getPeerSettings: () => ipcRenderer.invoke('get-peer-settings'),
  validatePeerAddress: (address, port) => ipcRenderer.invoke('validate-peer', address, port),
  setCustomPeerAddress: (address, port) => ipcRenderer.invoke('set-custom-peer', address, port),
  resetPeerToDefault: () => ipcRenderer.invoke('reset-peer-to-default'),
};

const syncIpc: Ipc<SyncApi> = {
  getSyncProgress: () => ipcRenderer.invoke('sync-get-progress'),
};

const updateIpc: UpdateApi = {
  getStatus: () => ipcRenderer.invoke('update-get-status'),
  checkForUpdates: () => ipcRenderer.invoke('update-check'),
  openReleasePage: () => ipcRenderer.invoke('update-open-release-page'),
  onStatusChanged: listener => {
    const handler = (_event: unknown, status: UpdateStatus) => listener(status);
    ipcRenderer.on('update-status-changed', handler);
    return () => {
      ipcRenderer.removeListener('update-status-changed', handler);
    };
  },
};

const appBridge: AppBridge = {
  window: windowIpc,
  wallet: walletIpc,
  hardwareWallet: hardwareWalletIpc,
  contacts: contactsIpc,
  sendHistory: sendHistoryIpc,
  appLock: appLockIpc,
  manager: managerIpc,
  sync: syncIpc,
  update: updateIpc,
};

contextBridge.exposeInMainWorld('appBridge', appBridge);
