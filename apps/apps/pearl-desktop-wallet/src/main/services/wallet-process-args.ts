interface WalletProcessArgsConfig {
  dataDir: string;
  peerAddress?: string;
  peerPort?: number;
}

interface WalletProcessNetworkConfig {
  rpcPort: number;
  walletFlag: string;
}

export function buildWalletArgs(
  config: WalletProcessArgsConfig,
  networkConfig: WalletProcessNetworkConfig,
  configFilePath: string
): string[] {
  const args = [
    '--usespv',
    `--appdata=${config.dataDir}`,
    `--configfile=${configFilePath}`,
    `--rpclisten=127.0.0.1:${networkConfig.rpcPort}`,
    '--noservertls',
  ];

  // Only pass --addpeer when the user has configured a complete custom peer.
  // Otherwise the daemon falls back to its built-in DNS seeding.
  if (config.peerAddress && config.peerPort) {
    args.push(`--addpeer=${config.peerAddress}:${config.peerPort}`);
  }

  if (networkConfig.walletFlag) {
    args.splice(1, 0, networkConfig.walletFlag);
  }

  return args;
}
