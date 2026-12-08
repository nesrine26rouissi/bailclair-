import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En développement, /webhook/... est redirigé vers n8n (pas de souci de CORS).
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    port: 5173,
    proxy: {
      '/webhook': { target: 'http://localhost:5678', changeOrigin: true },
    },
  },
})
