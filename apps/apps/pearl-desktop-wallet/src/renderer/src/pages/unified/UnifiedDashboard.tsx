import {Loader2} from 'lucide-react';
import {HardwareDashboard} from './HardwareDashboard';
import {EmptyAccountsState} from './EmptyAccountsState';
import {useAccountsStore, useActiveAccount} from '../../store/accountsStore';

export default function UnifiedDashboard() {
  const active = useActiveAccount();
  const accountsLoaded = useAccountsStore(state => state.accountsLoaded);

  if (active) {
    return <HardwareDashboard key={active.id} account={active} />;
  }

  if (!accountsLoaded) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }
  return <EmptyAccountsState />;
}
