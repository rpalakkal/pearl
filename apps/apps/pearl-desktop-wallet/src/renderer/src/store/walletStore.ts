import type {SyncPhase, SyncProgress} from '../../../types/app-bridge';
import {create} from 'zustand';

interface WalletState extends SyncProgress {
  syncPhase: SyncPhase;
  isBlockchainSynced: boolean;
  setProgress: (progress: SyncProgress | null) => void;
}

const idleProgress: SyncProgress = {
  headerHeight: 0,
  filterHeaderHeight: 0,
  blockHeight: 0,
  bestPeerHeight: 0,
  synced: false,
};

function derivePhase(progress: SyncProgress): SyncPhase {
  if (progress.synced) return 'synced';
  if (progress.bestPeerHeight <= 0) return 'idle';
  if (progress.headerHeight < progress.bestPeerHeight) return 'headers';
  if (progress.filterHeaderHeight < progress.headerHeight) return 'filters';
  return 'blocks';
}

export const useWalletStore = create<WalletState>()(set => ({
  ...idleProgress,
  syncPhase: 'idle',
  isBlockchainSynced: false,
  setProgress(progress) {
    const current = progress ?? idleProgress;
    set({...current, syncPhase: derivePhase(current), isBlockchainSynced: current.synced});
  },
}));
