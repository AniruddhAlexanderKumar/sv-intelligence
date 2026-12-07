import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import gateway from './api/gateway.js';

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'local-intelligence-gateway',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] === '/api/gateway') return void gateway(req, res);
        next();
      });
    }
  }]
});
