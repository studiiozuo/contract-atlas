/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Builds into the theme. WordPress reads dist/.vite/manifest.json (inc/vite.php).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: resolve(__dirname, '../theme/zuo-universe/assets/dist'),
    emptyOutDir: true,
    manifest: true,
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: resolve(__dirname, 'src/main.tsx'),
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/')) return 'three';
          if (id.includes('@react-three') || id.includes('three-stdlib') || id.includes('troika') || id.includes('maath')) return 'r3f';
          if (id.includes('node_modules/d3')) return 'd3';
          if (id.includes('node_modules/gsap') || id.includes('node_modules/lenis')) return 'motion';
          if (id.includes('node_modules/react')) return 'react';
          return undefined;
        },
      },
    },
  },
  server: { port: 5173, cors: true, origin: 'http://localhost:5173' },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
