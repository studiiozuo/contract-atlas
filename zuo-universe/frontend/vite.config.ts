/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Builds into the theme. WordPress reads dist/.vite/manifest.json (inc/vite.php).
export default defineConfig({
  plugins: [
    react(),
    {
      // n8ao has no `sideEffects` field, so the bare `import "n8ao"` left in the
      // @react-three/postprocessing barrel would drag the AO chunk into every effects load.
      name: 'zuo:n8ao-side-effect-free',
      transform(code, id) {
        if (/node_modules[\\/]n8ao[\\/]/.test(id)) return { code, map: null, moduleSideEffects: false };
        return null;
      },
    },
  ],
  base: './',
  build: {
    outDir: resolve(__dirname, '../theme/zuo-universe/assets/dist'),
    emptyOutDir: true,
    manifest: true,
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rolldownOptions: {
      input: resolve(__dirname, 'src/main.tsx'),
      output: {
        // Explicit groups (rolldown): post-processing stays in its own chunk, fetched only
        // by tiers that use it; three.js is shared by every scene.
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: 'fx-ao', test: /node_modules[\\/]n8ao[\\/]/, priority: 50 },
            { name: 'fx', test: /node_modules[\\/](@react-three[\\/]postprocessing|postprocessing|n8ao)[\\/]/, priority: 40 },
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 30 },
            { name: 'r3f', test: /node_modules[\\/](@react-three|three-stdlib|troika|maath|zustand|suspend-react|its-fine)/, priority: 20 },
            { name: 'd3', test: /node_modules[\\/]d3/, priority: 10 },
            { name: 'motion', test: /node_modules[\\/](gsap|lenis)[\\/]/, priority: 10 },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
  server: { port: 5173, cors: true, origin: 'http://localhost:5173' },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
