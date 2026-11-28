import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    host: true,
    proxy: {
      '/api': {
        target: 'https://nagarvaani-8md0.onrender.com',
        changeOrigin: true
      },
      '/uploads': {
        target: 'https://nagarvaani-8md0.onrender.com',
        changeOrigin: true
      }
    }
  }
})
