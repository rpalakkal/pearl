import {ipcMain} from 'electron';
import {ManagerService} from '../services/manager-service';
import * as appLock from '../config/app-lock';

function registerAppLockIpc(ms: ManagerService) {
  ipcMain.handle('app-lock-status', _event => appLock.getStatus());
  ipcMain.handle('app-lock-setup', (_event, password: string) => appLock.setup(password));
  ipcMain.handle('app-lock-unlock', (_event, password: string) => appLock.unlock(password));
  ipcMain.handle('app-lock-lock', (_event, options?: {force?: boolean}) =>
    ms.lockWallet(options)
  );
  ipcMain.handle('app-lock-change-password', (_event, current: string, next: string) =>
    appLock.changePassword(current, next)
  );
  ipcMain.handle('app-lock-reset', () => ms.resetApp());
}

export {registerAppLockIpc};
