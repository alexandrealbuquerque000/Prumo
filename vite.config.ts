import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Site estático para o GitHub Pages. A base é configurável por
// VITE_BASE_PATH (padrão: /Rebalanceia/, o nome do repositório).
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/Rebalanceia/',
  plugins: [react(), tailwindcss()],
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
});
