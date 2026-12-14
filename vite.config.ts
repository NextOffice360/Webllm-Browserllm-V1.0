import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const COOP_COEP_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  // credentialless unlocks SharedArrayBuffer (3-4x faster multi-thread CPU WASM)
  // while still permitting cross-origin Hugging Face CDN requests.
  'Cross-Origin-Embedder-Policy': 'credentialless',
};

export default defineConfig({
  // Relative paths allow deploying dist/ to root, subfolder (/ai/), PHP, or embed iframe
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  server: {
    headers: COOP_COEP_HEADERS,
    watch: {
      ignored: ['**/deploy/**', '**/dist/**'],
    },
  },
  preview: {
    headers: COOP_COEP_HEADERS,
  },
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    exclude: ['@mlc-ai/web-llm', '@huggingface/transformers', '@wllama/wllama'],
  },
});
