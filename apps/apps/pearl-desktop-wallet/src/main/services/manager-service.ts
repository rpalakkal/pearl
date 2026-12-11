import * as os from 'os';
import * as fs from 'fs';
import * as path from 'path';
import {Socket} from 'net';
import {promisify} from 'util';
import dns from 'dns';
import {ManagerApi} from '../../types/app-bridge.ts';
import {WalletService} from './wallet-service/wallet-service.ts';
import {WalletProcess} from './wallet-process.ts';
import {
  getCurrentNetworkConfig,
  getCurrentNetwork,
  setCurrentNetwork,
  getAllNetworks,
} from '../config/network-config';
import {
  getCustomPeer,
  getPeerSettings as getConfigPeerSettings,
  setCustomPeer,
  resetToDefaultPeer,
} from '../config/peer-settings';
import * as appLock from '../config/app-lock';
import {randomBytes} from 'crypto';
import { ensureDataDir, removeStaleSetupFiles } from './setup-file.ts';
import { assertPathContained, resolveWalletDataDir } from './wallet-paths.ts';
import { saveSelectedNetwork } from '../config/network-settings';

let sessionRpcCreds: {rpcUser: string; rpcPassword: string} | null = null;
function getSessionRpcCreds() {
  if (!sessionRpcCreds) {
    sessionRpcCreds = {
      rpcUser: randomBytes(16).toString('hex'),
      rpcPassword: randomBytes(32).toString('hex'),
    };
  }
  return sessionRpcCreds;
}

const dnsLookup = promisify(dns.lookup);
const baseWalletDir = path.join(os.homedir(), '.pearl-wallet', 'wallet-data');

// Oyster stores the shared hardware chain state and watch-only addresses here.
const CHAIN_HOST_NAME = '.chain-host';

// Chain-level SPV state files that are wallet-independent and safe to copy
// from legacy wallet caches when initializing the chain host.
const CHAIN_STATE_FILES = [
  'block_headers.bin',
  'reg_filter_headers.bin',
  'neutrino.db',
  'peers.json',
];

function getBaseConfig() {
  const networkConfig = getCurrentNetworkConfig();
  const customPeer = getCustomPeer();
  return {
    rpcHost: 'http://127.0.0.1',
    ...getSessionRpcCreds(),
    rpcPort: networkConfig.rpcPort,
    network: networkConfig.name,
    peerAddress: customPeer?.address,
    peerPort: customPeer?.port,
  };
}

class ManagerService implements ManagerApi {
  private walletService: WalletService | null = null;
  private walletProcess: WalletProcess | null = null;
  private chainHostStartPromise: Promise<WalletService> | null = null;

  // Serialize changes to the chain host and its network or peer configuration.
  private transition: Promise<unknown> = Promise.resolve();

  private runTransition<T>(work: () => Promise<T>): Promise<T> {
    const next = this.transition.catch(() => {}).then(work);
    this.transition = next;
    return next;
  }

  constructor(private readonly walletBaseDir: string = baseWalletDir) {
    try {
      ensureDataDir(path.dirname(this.walletBaseDir));
      ensureDataDir(this.walletBaseDir);
    } catch (error) {
      console.log('Failed to prepare wallet data directory:', error);
    }
    removeStaleSetupFiles(this.walletBaseDir, CHAIN_HOST_NAME);
  }

  private resolveChainHostDir(): string {
    const walletDataDir = resolveWalletDataDir(this.walletBaseDir, CHAIN_HOST_NAME);
    try {
      if (fs.lstatSync(walletDataDir).isSymbolicLink()) {
        throw new Error('Wallet data directory must not be a symbolic link');
      }
    } catch (error) {
      if (!(error instanceof Error && (error as NodeJS.ErrnoException).code === 'ENOENT')) {
        throw error;
      }
    }
    return walletDataDir;
  }

  async stopWalletProcess(options: {force?: boolean} = {}) {
    if (this.walletProcess) {
      await this.walletProcess.stop(options);
    }
  }

  async ensureChainHost(): Promise<WalletService> {
    if (appLock.getStatus() !== 'unlocked') {
      throw new Error('Unlock the app before using hardware accounts');
    }

    const running = this.getWalletServiceIfRunning();
    if (running) {
      return running;
    }

    if (!this.chainHostStartPromise) {
      this.chainHostStartPromise = this.runTransition(() => this.startChainHost()).finally(() => {
        this.chainHostStartPromise = null;
      });
    }
    return this.chainHostStartPromise;
  }

  private async startChainHost(): Promise<WalletService> {
    // Recheck state after earlier lifecycle transitions complete.
    const running = this.getWalletServiceIfRunning();
    if (running) {
      return running;
    }

    if (appLock.getStatus() !== 'unlocked') {
      throw new Error('Unlock the app before using hardware accounts');
    }

    const walletDataDir = this.resolveChainHostDir();
    const networkConfig = getCurrentNetworkConfig();
    const networkDir = assertPathContained(
      walletDataDir,
      path.join(walletDataDir, networkConfig.dataSubdir)
    );
    if (fs.lstatSync(networkDir, {throwIfNoEntry: false})?.isSymbolicLink()) {
      throw new Error('Wallet network directory must not be a symbolic link');
    }
    const walletDbPath = path.join(networkDir, 'wallet.db');
    const config = {...getBaseConfig(), baseWalletDir: this.walletBaseDir, dataDir: walletDataDir};

    const service = new WalletService(config);
    const walletProcess = new WalletProcess(config, service);
    this.walletService = service;
    this.walletProcess = walletProcess;

    if (!fs.existsSync(walletDbPath)) {
      ensureDataDir(networkDir);
      this.seedChainStateFrom(networkDir, networkConfig.dataSubdir);

      // Reuse an existing vaulted passphrase (a second network's create must
      // not clobber the first's entry); otherwise generate and store one.
      // The seed printed by wallet creation is deliberately discarded — this
      // wallet holds no user funds, only watch-only hardware imports.
      let passphrase = appLock.getWalletPassphrase(CHAIN_HOST_NAME);
      if (!passphrase) {
        passphrase = appLock.generateWalletPassphrase();
        appLock.storeWalletPassphrase(CHAIN_HOST_NAME, passphrase);
      }

      const createResult = await walletProcess.createChainHostWallet(passphrase);
      if (!createResult.success) {
        throw new Error(`Failed to create chain host wallet: ${createResult.error}`);
      }
      console.log('[ManagerService] Chain host wallet created');
    }

    try {
      if (appLock.getStatus() !== 'unlocked') {
        throw new Error('Unlock the app before using hardware accounts');
      }
      const result = await walletProcess.start();
      if (!result.success) {
        throw new Error(`Failed to start chain host: ${result.message}`);
      }
    } catch (error) {
      try {
        await walletProcess.stop({force: true});
      } catch (stopError) {
        console.error('Failed to stop chain host after failed startup:', stopError);
      }
      throw error;
    }
    console.log('[ManagerService] Chain host running');

    return service;
  }

  // Copies wallet-independent chain state (headers, filter headers, peers)
  // from the most recently synced wallet into a fresh chain-host dir so the
  // host doesn't re-download the whole header chain. Only runs while no
  // wallet process is up, so the source files are cold.
  private seedChainStateFrom(targetNetworkDir: string, dataSubdir: string) {
    try {
      let newestDir: string | null = null;
      let newestMtime = 0;

      for (const entry of fs.readdirSync(this.walletBaseDir, {withFileTypes: true})) {
        if (!entry.isDirectory() || entry.name.toLowerCase() === CHAIN_HOST_NAME) {
          continue;
        }
        const headersPath = path.join(this.walletBaseDir, entry.name, dataSubdir, 'block_headers.bin');
        if (!fs.existsSync(headersPath)) {
          continue;
        }
        const mtime = fs.statSync(headersPath).mtimeMs;
        if (mtime > newestMtime) {
          newestMtime = mtime;
          newestDir = path.join(this.walletBaseDir, entry.name, dataSubdir);
        }
      }

      if (!newestDir) {
        return;
      }

      for (const file of CHAIN_STATE_FILES) {
        const source = path.join(newestDir, file);
        if (fs.existsSync(source)) {
          fs.copyFileSync(source, path.join(targetNetworkDir, file));
        }
      }
      console.log(`[ManagerService] Seeded chain host headers from ${newestDir}`);
    } catch (error) {
      // Seeding is an optimization; a fresh header sync is the fallback.
      console.error('Failed to seed chain host headers:', error);
    }
  }

  lockWallet(options: {force?: boolean} = {}): Promise<void> {
    appLock.lock();
    return this.runTransition(() => this.stopWalletProcess(options));
  }

  getWalletServiceIfRunning(): WalletService | null {
    if (
      appLock.getStatus() !== 'unlocked' ||
      !this.walletProcess?.isRunning() ||
      this.walletProcess.isStopping()
    ) {
      return null;
    }
    return this.walletService;
  }

  resetApp(): Promise<void> {
    appLock.lock();
    return this.runTransition(async () => {
      await this.stopWalletProcess({force: true});
      appLock.archiveVaultForReset();
    });
  }

  // Network management methods
  async getNetworkInfo() {
    const current = getCurrentNetwork();
    const networks = getAllNetworks();
    const config = getCurrentNetworkConfig();

    return {
      currentNetwork: current,
      availableNetworks: networks,
      networkConfig: config,
    };
  }

  async setNetwork(network: string) {
    // Validate network
    if (network !== 'mainnet' && network !== 'testnet') {
      throw new Error(`Invalid network: ${network}`);
    }

    return this.runTransition(async () => {
      await this.stopWalletProcess();
      setCurrentNetwork(network);
      saveSelectedNetwork(network);
      return {success: true, network};
    });
  }

  // Peer settings management
  async getPeerSettings() {
    return getConfigPeerSettings();
  }

  async validatePeerAddress(
    address: string,
    port: number
  ): Promise<{valid: boolean; error?: string}> {
    try {
      // Step 1: Check if host resolves via DNS
      console.log(`[ManagerService] Validating peer: ${address}:${port}`);

      try {
        await dnsLookup(address);
        console.log(`[ManagerService] ✅ DNS lookup successful for ${address}`);
      } catch (dnsError) {
        console.error(`[ManagerService] ❌ DNS lookup failed for ${address}:`, dnsError);
        return {
          valid: false,
          error: `Please make sure your internet connection is stable and that ${address} is responsive`,
        };
      }

      // Step 2: Try to connect to the port
      return new Promise(resolve => {
        const socket = new Socket();
        const timeout = 5000; // 5 second timeout

        const cleanup = () => {
          socket.destroy();
        };

        socket.setTimeout(timeout);

        socket.on('connect', () => {
          console.log(`[ManagerService] ✅ Successfully connected to ${address}:${port}`);
          cleanup();
          resolve({valid: true});
        });

        socket.on('timeout', () => {
          console.error(`[ManagerService] ❌ Connection timeout for ${address}:${port}`);
          cleanup();
          resolve({
            valid: false,
            error: `Connection timeout: ${address}:${port} is not responding. Please verify the address and port.`,
          });
        });

        socket.on('error', err => {
          console.error(
            `[ManagerService] ❌ Connection error for ${address}:${port}:`,
            err.message
          );
          cleanup();
          resolve({
            valid: false,
            error: `Cannot connect to ${address}:${port}. Error: ${err.message}`,
          });
        });

        socket.connect(port, address);
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error(`[ManagerService] ❌ Peer validation failed:`, errorMessage);
      return {valid: false, error: `Validation failed: ${errorMessage}`};
    }
  }

  setCustomPeerAddress(address: string, port: number) {
    return this.runTransition(async () => {
      await this.stopWalletProcess();
      setCustomPeer(address, port);
      return {success: true};
    });
  }

  resetPeerToDefault() {
    return this.runTransition(async () => {
      await this.stopWalletProcess();
      resetToDefaultPeer();
      return {success: true};
    });
  }
}

export {ManagerService};
