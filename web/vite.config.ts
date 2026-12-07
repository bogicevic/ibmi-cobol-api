import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const { API_PROXY_TARGET = 'http://127.0.0.1:3000' } = loadEnv(mode, process.cwd(), 'API_');
  const proxy = { '/api': { target: API_PROXY_TARGET } };

  return {
    base: './',
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      proxy,
    },
    preview: { host: '127.0.0.1', proxy },
  };
});
