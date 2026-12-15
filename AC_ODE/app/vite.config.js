import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  base: './', // Use relative paths for ODE custom_app bundle
  plugins: [react()],
  optimizeDeps: {
    include: ['react', 'react-dom', 'react/jsx-runtime'],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false, // Disable source maps for production (to reduce bundle size)
    chunkSizeWarningLimit: 1600,
    // Build configuration for ODE custom_app bundle
    rollupOptions: {
      // No external dependencies needed for Formulus
    }
  }
})
