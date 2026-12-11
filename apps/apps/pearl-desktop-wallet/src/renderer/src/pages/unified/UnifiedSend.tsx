import {Navigate, useNavigate} from 'react-router-dom';
import SendHeader from '../send-transaction/SendHeader';
import {HardwareSendPanel} from '../hardware-wallet/HardwareSendPanel';
import {useHardwareAccount} from '../../hooks/hardware/useHardwareAccount';
import {useActiveAccount} from '../../store/accountsStore';
import type {WalletAccount} from '../../lib/accounts';

export default function UnifiedSend() {
  const active = useActiveAccount();

  if (active) {
    return <HardwareSendPage key={active.id} account={active} />;
  }

  return <Navigate to="/wallet" replace />;
}

function HardwareSendPage({account}: {account: WalletAccount}) {
  const navigate = useNavigate();
  const hardware = useHardwareAccount(account);

  return (
    <div className="flex h-full w-full flex-col bg-transparent">
      <SendHeader title="Send Pearl" onBack={() => navigate('/wallet')} />
      <div className="flex-1 overflow-y-auto px-8 py-12">
        <div className="flex justify-center">
          <div className="w-full max-w-xl space-y-4">
            {hardware.send && (
              <HardwareSendPanel actions={hardware.actions} model={hardware.send} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
