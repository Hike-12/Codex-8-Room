import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (!id.includes('/node_modules/three/build/')) return
          if (id.endsWith('/three.core.js')) return 'three-core'
          if (id.endsWith('/three.module.js')) return 'three-renderer'
        },
      },
    },
  },
})
