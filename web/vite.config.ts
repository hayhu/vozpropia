import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The VozPropia server (FastAPI, :7860) serves the build and proxies /engine
// to the VoiceStudio engine. In dev, Vite forwards the same paths to it.
const SERVER = 'http://127.0.0.1:7860'

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    proxy: {
      '/engine': { target: SERVER, changeOrigin: true },
      '/api': { target: SERVER, changeOrigin: true },
    },
  },
})
