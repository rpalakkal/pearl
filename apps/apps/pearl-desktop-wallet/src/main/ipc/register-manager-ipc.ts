import { ipcMain } from 'electron';
import { ManagerService } from '../services/manager-service';

function registerManagerIpc(ms: ManagerService) {
  // Network management
  ipcMain.handle('get-network-info', () => ms.getNetworkInfo());
  ipcMain.handle('set-network', (_, network) => ms.setNetwork(network));

  // Peer settings management
  ipcMain.handle('get-peer-settings', () => ms.getPeerSettings());
  ipcMain.handle('validate-peer', (_, address, port) => ms.validatePeerAddress(address, port));
  ipcMain.handle('set-custom-peer', (_, address, port) => ms.setCustomPeerAddress(address, port));
  ipcMain.handle('reset-peer-to-default', () => ms.resetPeerToDefault());
}

export { registerManagerIpc };
