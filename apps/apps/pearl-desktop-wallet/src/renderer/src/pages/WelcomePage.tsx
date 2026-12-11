import {Button} from '@/components/ui/button';
import {ShieldCheck, ArrowRightLeft, BarChart3, Usb} from 'lucide-react';
import {Link, useNavigate} from 'react-router-dom';
import {useEffect, useState} from 'react';
import {NetworkSelector} from '../components/NetworkSelector';
import {SettingsButton} from '../components/SettingsButton';
import {Logo, LogoSmall} from '@pearl/ui';

const features = [
  {
    icon: ShieldCheck,
    title: 'Secure Storage',
    description: 'Your keys never leave your device',
  },
  {
    icon: ArrowRightLeft,
    title: 'Easy Transactions',
    description: 'Send and receive Pearl with ease',
  },
  {
    icon: BarChart3,
    title: 'Track Portfolio',
    description: 'Monitor your assets in real-time',
  },
];

export default function WelcomePage() {
  const navigate = useNavigate();
  const [isCheckingWallet, setIsCheckingWallet] = useState(true);

  useEffect(() => {
    void boot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Boot router: the app-wide lock decides where we land.
  const boot = async () => {
    try {
      const status = await window.appBridge.appLock.getStatus();

      if (status !== 'uninitialized') {
        navigate('/unlock', {replace: true});
      }
    } catch (error) {
      console.error('[WelcomePage] Boot check failed:', error);
    } finally {
      setIsCheckingWallet(false);
    }
  };

  if (isCheckingWallet) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-transparent text-gray-900">
        <div className="bg-brand-green mb-6 rounded-2xl p-4">
          <Logo className="h-10 w-10 text-white" />
        </div>
        <h1 className="mb-4 text-2xl font-bold">Pearl Wallet</h1>
        <div className="border-brand-green mb-4 h-8 w-8 animate-spin rounded-full border-2 border-t-transparent" />
        <p className="text-gray-600">Checking app lock…</p>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center bg-transparent p-8 text-center text-gray-900">
      {/* Network Selector & Settings - Top Right */}
      <div className="absolute right-8 top-8 flex items-center gap-3">
        <NetworkSelector />
        <SettingsButton />
      </div>

      <div className="bg-brand-green mb-4 rounded-2xl p-4">
        <LogoSmall className="h-12 w-auto" />
      </div>
      <h1 className="text-4xl font-bold">Pearl Wallet</h1>
      <p className="mt-1 text-gray-600">The official Pearl (PRL) Open Source Desktop Wallet</p>

      <div className="my-10 w-full max-w-xs space-y-6 text-left">
        {features.map(feature => (
          <div key={feature.title} className="flex items-center gap-4">
            <div className="bg-brand-light-green/20 rounded-full p-2">
              <feature.icon className="text-brand-green h-6 w-6" />
            </div>
            <div>
              <h3 className="font-semibold">{feature.title}</h3>
              <p className="text-sm text-gray-600">{feature.description}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="w-full max-w-xs space-y-3">
        <Button asChild size="lg" className="w-full">
          <Link to="/onboarding/connect-hardware">
            <Usb className="h-4 w-4" />
            Connect Hardware Wallet
          </Link>
        </Button>
      </div>
    </div>
  );
}
