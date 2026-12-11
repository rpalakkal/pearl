import {resolve} from 'path';
import {defineConfig, externalizeDepsPlugin} from 'electron-vite';
import react from '@vitejs/plugin-react';

// Permit Vite's Fast Refresh preamble and WebSocket during development.
function devCspPlugin() {
  return {
    name: 'pearl-dev-csp',
    apply: 'serve' as const,
    transformIndexHtml(html: string) {
      return html
        .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
        .replace("connect-src 'self'", "connect-src 'self' ws:");
    },
  };
}

export default defineConfig({
  main: {
    // @pearl/wallet-core ships TypeScript sources, so it must be bundled into
    // the main process instead of left as a runtime import.
    plugins: [externalizeDepsPlugin({exclude: ['@pearl/wallet-core']})],
    build: {
      rollupOptions: {
        input: resolve(__dirname, 'src/main/index.ts'),
      },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: resolve(__dirname, 'src/preload/index.ts'),
        // Electron requires CommonJS for sandboxed preload scripts even when package.json is type: module.
        output: {
          format: 'cjs',
          entryFileNames: '[name].cjs',
        },
      },
    },
  },
  renderer: {
    define: {
      process: 'globalThis.process',
      global: 'globalThis',
    },
    resolve: {
      alias: {
        '@renderer': resolve(__dirname, 'src/renderer/src'),
        '@': resolve(__dirname, 'src/renderer/src'),
        crypto: resolve(__dirname, '../../packages/wallet-core/src/nodeCryptoShim.ts'),
        events: resolve(__dirname, 'node_modules/events'),
        stream: resolve(__dirname, 'node_modules/stream-browserify'),
        util: resolve(__dirname, 'node_modules/util'),
      },
    },
    plugins: [react(), devCspPlugin()],
    css: {
      postcss: './postcss.config.mjs',
    },
  },
});
