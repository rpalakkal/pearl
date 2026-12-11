import {useEffect, useState} from 'react';
import {SyncWallet} from '../../SyncWallet';
import {Outlet, useNavigate} from 'react-router-dom';
import {Lock} from 'lucide-react';
import {AccountSwitcher} from './AccountSwitcher';
import {SyncStatusChip} from './SyncStatusChip';
import {NetworkSelector} from '../NetworkSelector';
import {SettingsButton} from '../SettingsButton';
import {useAccountsStore, useActiveAccount} from '../../store/accountsStore';
import {useWalletStore} from '../../store/walletStore';
import {useAppLockGuard} from '../../hooks/useAppLockGuard';
import {accountDisplayName} from '../../lib/accounts';

/**
 * Persistent chrome for everything behind the app lock: account switcher,
 * network selector, settings, and the app-wide Lock button.
 */
export default function AppShell() {
  useAppLockGuard();
  const navigate = useNavigate();
  const activateInitialAccount = useAccountsStore(state => state.activateInitialAccount);
  const [isLocking, setIsLocking] = useState(false);
  const network = useAccountsStore(state => state.network);
  const active = useActiveAccount();
  const syncPhase = useWalletStore(state => state.syncPhase);
  const isTestnet = network === 'testnet';

  useEffect(() => {
    void activateInitialAccount();
  }, [activateInitialAccount]);

  useEffect(() => {
    const name = active ? accountDisplayName(active) : null;
    const net = isTestnet ? 'Testnet' : 'Mainnet';
    document.title = name ? `${name} — ${net} — Pearl Wallet` : 'Pearl Wallet';
    return () => {
      document.title = 'Pearl Wallet';
    };
  }, [active, isTestnet]);

  async function handleLock() {
    setIsLocking(true);
    try {
      // Use a shorter shutdown deadline during block recovery.
      await window.appBridge.appLock.lock({force: syncPhase === 'blocks'});
    } catch (error) {
      console.error('Failed to lock the app:', error);
    } finally {
      navigate('/unlock');
    }
  }

  return (
    <div className="flex h-full w-full flex-col">
      <SyncWallet />
      <header
        className={`flex flex-shrink-0 items-center justify-between border-b px-4 py-2 shadow-sm backdrop-blur-sm sm:px-6 ${
          isTestnet ? 'border-amber-200 bg-amber-50/80' : 'border-gray-200 bg-white/80'
        }`}
      >
        <div className="flex items-center gap-3">
          <AccountSwitcher />
          {isTestnet && (
            <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
              TESTNET
            </span>
          )}
          <SyncStatusChip />
        </div>
        <div className="flex items-center gap-3">
          <NetworkSelector />
          <SettingsButton />
          <button
            type="button"
            onClick={() => void handleLock()}
            title="Lock the app"
            disabled={isLocking}
            className="flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 shadow-sm transition-all hover:border-gray-400 hover:bg-gray-50"
          >
            <Lock className="h-4 w-4" />
            Lock
          </button>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-hidden">
        <Outlet />
      </main>

    </div>
  );
}
