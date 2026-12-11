import {ipcMain} from 'electron';
import {ManagerService} from '../services/manager-service';

function registerSyncIpc(manager: ManagerService) {
  ipcMain.handle('sync-get-progress', () =>
    manager.getWalletServiceIfRunning()?.getSyncProgress() ?? null
  );
}

export {registerSyncIpc};
