import {useEffect, useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {
  Check,
  ChevronDown,
  HardDrive,
  Settings2,
  Usb,
  Wallet,
} from 'lucide-react';
import {useAccountsStore} from '../../store/accountsStore';
import {accountDisplayName, type WalletAccount} from '../../lib/accounts';
import {readCachedBalances, type CachedBalance} from '../../lib/accountBalanceCache';
import {formatPearlAmount} from '../../lib/crypto';

function truncateAddress(address: string): string {
  if (address.length <= 16) {
    return address;
  }
  return `${address.slice(0, 9)}…${address.slice(-5)}`;
}

function AccountIcon({account}: {account: WalletAccount}) {
  return account.vendor === 'ledger' ? (
    <Usb className="h-4 w-4 flex-shrink-0 text-gray-500" />
  ) : (
    <HardDrive className="h-4 w-4 flex-shrink-0 text-gray-500" />
  );
}

export function AccountSwitcher() {
  const navigate = useNavigate();
  const {accounts, activeAccountId, setActiveAccount, network} = useAccountsStore();
  const [isOpen, setIsOpen] = useState(false);

  const active = accounts.find(account => account.id === activeAccountId) ?? null;
  // Snapshot the cached balances each time the dropdown opens.
  const cachedBalances = useMemo<Record<string, CachedBalance>>(
    () => (isOpen ? readCachedBalances(network) : {}),
    [isOpen, network]
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  function AccountBalance({account}: {account: WalletAccount}) {
    const entry = cachedBalances[account.id];
    const value = entry?.balancePrl;

    if (typeof value !== 'number') {
      return null;
    }
    return (
      <span
        className="flex-shrink-0 text-xs tabular-nums text-gray-500"
        title={entry ? `as of ${new Date(entry.updatedAt).toLocaleString()}` : undefined}
      >
        {formatPearlAmount(value)} PRL
      </span>
    );
  }

  function selectAccount(account: WalletAccount) {
    setIsOpen(false);
    setActiveAccount(account.id);
    navigate('/wallet');
  }

  function connectHardwareWallet() {
    setIsOpen(false);
    navigate('/onboarding/connect-hardware');
  }

  function AccountDetailsShortcut() {
    return (
      <span
        role="button"
        tabIndex={0}
        title="Account details"
        onClick={event => {
          event.stopPropagation();
          setIsOpen(false);
          navigate('/account');
        }}
        onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.stopPropagation();
            setIsOpen(false);
            navigate('/account');
          }
        }}
        className="rounded p-1 text-gray-400 transition-colors hover:bg-gray-200 hover:text-gray-700"
      >
        <Settings2 className="h-4 w-4" />
      </span>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm shadow-sm transition-all hover:border-gray-400 hover:bg-gray-50 disabled:opacity-60"
      >
        {active ? (
          <AccountIcon account={active} />
        ) : (
          <Wallet className="h-4 w-4 text-gray-400" />
        )}
        <span className="max-w-[180px] truncate font-medium text-gray-900">
          {active ? accountDisplayName(active) : 'No account'}
        </span>
        <ChevronDown className="h-4 w-4 text-gray-500" />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setIsOpen(false)} />
          <div className="absolute left-0 top-full z-30 mt-2 max-h-[70vh] w-80 overflow-y-auto rounded-lg border border-gray-300 bg-white py-2 shadow-lg">
            {accounts.length > 0 && (
              <div>
                <div className="px-4 py-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
                  Hardware
                </div>
                {accounts.map(account => (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => selectAccount(account)}
                    className="flex w-full items-start gap-2 px-4 py-2 text-left text-sm transition-colors hover:bg-gray-100"
                  >
                    <span className="mt-0.5">
                      <AccountIcon account={account} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-gray-900">
                          {accountDisplayName(account)}
                        </span>
                        {account.id === activeAccountId && (
                          <>
                            <Check className="h-4 w-4 flex-shrink-0 text-green-600" />
                            <AccountDetailsShortcut />
                          </>
                        )}
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate font-mono text-xs text-gray-400">
                          {truncateAddress(account.address)}
                        </span>
                        <AccountBalance account={account} />
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="mt-1 border-t border-gray-200 pt-1">
              <button
                type="button"
                onClick={connectHardwareWallet}
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-gray-900 transition-colors hover:bg-gray-100"
              >
                <Usb className="h-4 w-4 text-gray-500" />
                Connect hardware wallet
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
