import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const isSSR = process.env.BUILD_TARGET === 'ssr'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true
      }
    }
  },
  build: {
    sourcemap: true,
    rollupOptions: isSSR ? {} : {
      output: {
        manualChunks: {
          vue: ['vue'],
          aeroelastic: ['./src/aeroelastic_framework.js']
        }
      }
    }
  },
  ssr: {
    external: ['express', 'cors', 'sql.js', 'compression']
  }
})
