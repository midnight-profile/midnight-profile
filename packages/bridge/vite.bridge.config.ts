import { defineConfig } from 'vite';
import wasm from 'vite-plugin-wasm';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(rootDir, '../../crates/profile-frontend/public/js');

/** Lace / Compact bridge as ESM for the Leptos / Trunk UI (same pattern as midnight-srs). */
export default defineConfig({
  cacheDir: './.vite-bridge',
  publicDir: false,
  build: {
    target: 'esnext',
    minify: false,
    lib: {
      entry: resolve(rootDir, 'src/browser.ts'),
      formats: ['es'],
      fileName: () => 'midnight-profile.js',
    },
    outDir,
    emptyOutDir: true,
    commonjsOptions: {
      transformMixedEsModules: true,
      extensions: ['.js', '.cjs'],
      ignoreDynamicRequires: true,
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
  plugins: [
    wasm(),
    {
      name: 'wasm-module-resolver',
      resolveId(source, importer) {
        if (
          source === '@midnight-ntwrk/onchain-runtime-v3' &&
          importer &&
          importer.includes('@midnight-ntwrk/compact-runtime')
        ) {
          return { id: source, external: false, moduleSideEffects: true };
        }
        return null;
      },
    },
  ],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  resolve: {
    extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json', '.wasm'],
    mainFields: ['browser', 'module', 'main'],
  },
});
