import {useEffect} from 'react';
import {useWalletStore} from './store/walletStore';

export function SyncWallet() {
  const setProgress = useWalletStore(state => state.setProgress);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      let synced = false;
      try {
        const progress = await window.appBridge.sync.getSyncProgress();
        if (cancelled) return;
        setProgress(progress);
        synced = progress?.synced ?? false;
      } catch {
        // Oyster may be between starts, or not ready to report progress.
      }
      if (!cancelled) {
        timer = setTimeout(poll, synced ? 60_000 : 5_000);
      }
    }

    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      setProgress(null);
    };
  }, [setProgress]);

  return null;
}
