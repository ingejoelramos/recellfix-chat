import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const pagina = (ruta) => fileURLToPath(new URL(ruta, import.meta.url))

// Dos páginas independientes: el chat (/) y el ERP del taller (/erp/).
// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [react()],
  build: {
    rollupOptions: {
      input: { chat: pagina('./index.html'), erp: pagina('./erp/index.html') },
    },
  },
})
