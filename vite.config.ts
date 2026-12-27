import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const CESIUM_BASE_URL = 'cesium';

export default defineConfig({
  define: {
    CESIUM_BASE_URL: JSON.stringify(`/${CESIUM_BASE_URL}`),
  },
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        { src: 'node_modules/cesium/Build/Cesium/Workers', dest: CESIUM_BASE_URL },
        { src: 'node_modules/cesium/Build/Cesium/ThirdParty', dest: CESIUM_BASE_URL },
        { src: 'node_modules/cesium/Build/Cesium/Assets', dest: CESIUM_BASE_URL },
        { src: 'node_modules/cesium/Build/Cesium/Widgets', dest: CESIUM_BASE_URL },
      ],
    }),
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          cesium: ['cesium'],
          rapier: ['@dimforge/rapier3d-compat'],
        },
      },
    },
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.test.ts'],
  },
});
