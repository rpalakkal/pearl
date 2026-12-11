import {useEffect, useMemo, useState} from 'react';
import {ArrowLeft, HardDrive, Loader2, Usb} from 'lucide-react';
import {Link, useNavigate} from 'react-router-dom';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {
  connectHardwareWallet,
  getHardwareWalletErrorMessage,
  getPearlHardwareWalletPath,
  MAX_HARDWARE_WALLET_ACCOUNT_INDEX,
  MAX_HARDWARE_WALLET_ADDRESS_INDEX,
  normalizePearlNetwork,
  preloadHardwareWalletSupport,
  type HardwareWalletVendor,
  type PearlNetwork,
} from '../../lib/hardwareWallet';
import {
  getNextHardwareWalletAddressIndex,
  listStoredHardwareAccounts,
  saveStoredHardwareAccount,
} from '../../lib/hardwareWalletStorage';
import {
  hardwareAccountLogContext,
  logHardwareWalletEvent,
  getErrorLogMessage,
} from '../hardware-wallet/pageModel';
import {useAccountsStore} from '../../store/accountsStore';
import {hardwareAccountId} from '../../lib/accounts';
import {useAppLockGuard} from '../../hooks/useAppLockGuard';

const vendors: Array<{vendor: HardwareWalletVendor; label: string; icon: typeof Usb}> = [
  {vendor: 'ledger', label: 'Ledger', icon: Usb},
  {vendor: 'trezor', label: 'Trezor', icon: HardDrive},
];

/**
 * Onboarding flow for hardware accounts: pick the vendor and path, run the
 * device discovery ceremony once, remember the account, and activate it. The
 * device is only needed again at signing/verification time.
 */
export default function ConnectHardware() {
  useAppLockGuard();
  const navigate = useNavigate();
  const {refreshAccounts, setActiveAccount} = useAccountsStore();

  const [network, setNetwork] = useState<PearlNetwork>('mainnet');
  const [vendor, setVendor] = useState<HardwareWalletVendor>('ledger');
  const [accountIndexInput, setAccountIndexInput] = useState('0');
  const [addressIndexInput, setAddressIndexInput] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    preloadHardwareWalletSupport();
    window.appBridge.manager
      .getNetworkInfo()
      .then(info => setNetwork(normalizePearlNetwork(info.currentNetwork)))
      .catch(() => setNetwork('mainnet'));
  }, []);

  const storedAccounts = useMemo(
    () => listStoredHardwareAccounts(network, vendor),
    [network, vendor]
  );
  const accountIndex = accountIndexInput === '' ? NaN : Number(accountIndexInput);
  const accountIndexValid =
    Number.isInteger(accountIndex) &&
    accountIndex >= 0 &&
    accountIndex <= MAX_HARDWARE_WALLET_ACCOUNT_INDEX;
  const suggestedAddressIndex = accountIndexValid
    ? getNextHardwareWalletAddressIndex(storedAccounts, accountIndex) ?? 0
    : 0;
  const addressIndexValue = addressIndexInput ?? String(suggestedAddressIndex);
  const addressIndex = addressIndexValue === '' ? NaN : Number(addressIndexValue);
  const addressIndexValid =
    Number.isInteger(addressIndex) &&
    addressIndex >= 0 &&
    addressIndex <= MAX_HARDWARE_WALLET_ADDRESS_INDEX;
  const derivationPath =
    accountIndexValid && addressIndexValid
      ? getPearlHardwareWalletPath(network, vendor, addressIndex, accountIndex)
      : null;

  async function connect() {
    if (!derivationPath || isConnecting) return;

    setIsConnecting(true);
    setError(null);
    logHardwareWalletEvent('connect:start', {
      vendor,
      network,
      accountIndex,
      addressIndex,
      path: derivationPath,
    });

    try {
      const account = await connectHardwareWallet(vendor, network, addressIndex, accountIndex);
      saveStoredHardwareAccount(account);
      logHardwareWalletEvent('connect:success', hardwareAccountLogContext(account));

      await refreshAccounts();
      await setActiveAccount(hardwareAccountId(account));
      navigate('/wallet');
    } catch (err) {
      console.error('Failed to connect hardware wallet:', err);
      logHardwareWalletEvent(
        'connect:error',
        {vendor, network, error: getErrorLogMessage(err)},
        'error'
      );
      setError(getHardwareWalletErrorMessage(err, vendor));
      setIsConnecting(false);
    }
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-transparent text-gray-900">
      <div className="flex flex-shrink-0 items-center gap-4 px-4 py-4 sm:px-8 sm:py-6">
        <Button
          variant="ghost"
          size="sm"
          asChild
          className="text-gray-700 hover:bg-gray-100 hover:text-gray-900"
        >
          <Link to="/wallet">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <h1 className="text-xl font-semibold">Connect Hardware Wallet</h1>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-8 sm:px-8">
        <div className="mx-auto w-full max-w-md space-y-6 py-4 sm:py-8">
          <div className="text-center">
            <div className="bg-brand-green mb-4 inline-flex rounded-2xl p-4">
              <Usb className="h-10 w-10 text-white" />
            </div>
            <p className="text-sm text-gray-600">
              Plug in and unlock your device, open its Bitcoin app, then connect. The device is
              only needed again when you sign or verify.
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium text-gray-700">Device</div>
            <div className="grid grid-cols-2 gap-3">
              {vendors.map(option => {
                const Icon = option.icon;
                const selected = vendor === option.vendor;
                return (
                  <button
                    key={option.vendor}
                    type="button"
                    onClick={() => {
                      if (selected) return;
                      setVendor(option.vendor);
                      setAddressIndexInput(null);
                    }}
                    disabled={isConnecting}
                    className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition-colors disabled:opacity-50 ${
                      selected
                        ? 'border-brand-green bg-brand-light-green/20 text-gray-900'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    <Icon className={selected ? 'text-brand-green h-4 w-4' : 'h-4 w-4'} />
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="hardware-account-index">Account index</Label>
                <Input
                  id="hardware-account-index"
                  type="number"
                  min={0}
                  max={MAX_HARDWARE_WALLET_ACCOUNT_INDEX}
                  step={1}
                  value={accountIndexInput}
                  onChange={e => {
                    setAccountIndexInput(e.target.value);
                    setAddressIndexInput(null);
                  }}
                  disabled={isConnecting}
                  aria-invalid={!accountIndexValid}
                  aria-describedby="hardware-account-index-help"
                  className="font-mono"
                />
                <p
                  id="hardware-account-index-help"
                  className={accountIndexValid ? 'text-xs text-gray-500' : 'text-xs text-red-700'}
                >
                  {accountIndexValid
                    ? 'Choose 1 for the second account.'
                    : `Enter a whole number from 0 to ${MAX_HARDWARE_WALLET_ACCOUNT_INDEX}.`}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="hardware-address-index">Address index</Label>
                <Input
                  id="hardware-address-index"
                  type="number"
                  min={0}
                  max={MAX_HARDWARE_WALLET_ADDRESS_INDEX}
                  step={1}
                  value={addressIndexValue}
                  onChange={e => setAddressIndexInput(e.target.value)}
                  disabled={isConnecting}
                  aria-invalid={!addressIndexValid}
                  aria-describedby="hardware-address-index-help"
                  className="font-mono"
                />
                <p
                  id="hardware-address-index-help"
                  className={addressIndexValid ? 'text-xs text-gray-500' : 'text-xs text-red-700'}
                >
                  {addressIndexValid
                    ? 'Choose 0 for the first receive address.'
                    : `Enter a whole number from 0 to ${MAX_HARDWARE_WALLET_ADDRESS_INDEX}.`}
                </p>
              </div>
            </div>
            {derivationPath && (
              <p className="text-xs text-gray-500">
                Derivation path <span className="font-mono">{derivationPath}</span>
              </p>
            )}
            {derivationPath && storedAccounts.some(account => account.path === derivationPath) && (
              <p className="text-xs text-amber-700">
                This path is already saved for a device. Connect it again to select that address.
              </p>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          <Button
            type="button"
            className="h-12 w-full"
            onClick={() => void connect()}
            disabled={isConnecting || !derivationPath}
          >
            {isConnecting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Approve on your {vendors.find(v => v.vendor === vendor)?.label}…
              </>
            ) : (
              <>
                <Usb className="h-5 w-5" />
                Connect
              </>
            )}
          </Button>

          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
            Hardware wallet funds are shown separately from software wallet balances. The device
            may display the equivalent Bitcoin-format address during confirmation.
          </div>
        </div>
      </div>
    </div>
  );
}
