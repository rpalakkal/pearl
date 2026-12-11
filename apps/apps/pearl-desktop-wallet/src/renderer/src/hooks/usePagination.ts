import { useCallback, useEffect, useRef, useState } from 'react';
import { Transaction } from '../../../types/transaction';

// A transaction can list several rows (a payment to several addresses), so match rows already shown by row, not txid.
const rowKey = (tx: Transaction) => `${tx.type}_${tx.txid}_${tx.address}_${tx.amount}`;

interface UsePaginationOptions {
  pageSize?: number;
  // When false the hook stays idle (used while a hardware account is active
  // and the software transaction list is not the data source).
  enabled?: boolean;
  // Restarts from the first page when it changes (e.g. the active account
  // id), so a switch never shows the previous account's transactions.
  resetKey?: string | null;
}

interface UsePaginationResult {
  activities: Transaction[];
  loading: boolean;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  refresh: () => void;
}

export function usePagination(options: UsePaginationOptions = {}): UsePaginationResult {
  const { pageSize = 20, enabled = true, resetKey = null } = options;

  const [activities, setActivities] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(true);
  // Mirrored in refs so loadMore stays identity-stable across renders and a
  // reset can invalidate in-flight responses (generation bump).
  const offsetRef = useRef(0);
  const loadingRef = useRef(false);
  const hasMoreRef = useRef(true);
  const generationRef = useRef(0);

  const loadMore = useCallback(async () => {
    if (loadingRef.current || !hasMoreRef.current) return;
    const generation = generationRef.current;
    loadingRef.current = true;
    setLoading(true);

    try {
      const offset = offsetRef.current;
      const txs = await window.appBridge.wallet.listTransactions(pageSize, offset);
      if (generationRef.current !== generation) {
        return; // account switched mid-flight
      }
      setActivities(prev => {
        const existingRows = new Set(prev.map(rowKey));
        const newRows = txs.filter(tx => !existingRows.has(rowKey(tx)));
        return [...prev, ...newRows];
      });
      offsetRef.current = offset + pageSize;
      if (txs.length < pageSize) {
        hasMoreRef.current = false;
        setHasMore(false);
      }
    } catch (err) {
      if (generationRef.current !== generation) {
        return;
      }
      console.error('Failed to load activities:', err);
      hasMoreRef.current = false;
      setHasMore(false);
    } finally {
      if (generationRef.current === generation) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  }, [pageSize]);

  const reset = useCallback(() => {
    generationRef.current += 1;
    offsetRef.current = 0;
    loadingRef.current = false;
    hasMoreRef.current = true;
    setActivities([]);
    setHasMore(true);
    setLoading(false);
  }, []);

  useEffect(() => {
    reset();
    if (enabled) {
      void loadMore();
    }
  }, [enabled, resetKey, loadMore, reset]);

  return {
    activities,
    loading,
    hasMore,
    loadMore,
    refresh: () => {
      reset();
      void loadMore();
    },
  };
}
