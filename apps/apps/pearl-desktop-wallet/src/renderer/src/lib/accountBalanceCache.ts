// Cache the last balance for each hardware account for the account picker.

export interface CachedBalance {
  balancePrl: number;
  updatedAt: number;
}

function cacheKey(network: string): string {
  return `pearl.accountBalances.v1.${network}`;
}

export function readCachedBalances(network: string): Record<string, CachedBalance> {
  try {
    const raw = localStorage.getItem(cacheKey(network));
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as Record<string, CachedBalance>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeCachedBalance(network: string, accountId: string, balancePrl: number): void {
  if (!Number.isFinite(balancePrl)) {
    return;
  }
  try {
    const balances = readCachedBalances(network);
    balances[accountId] = {balancePrl, updatedAt: Date.now()};
    localStorage.setItem(cacheKey(network), JSON.stringify(balances));
  } catch (error) {
    console.warn('Failed to cache account balance:', error);
  }
}
