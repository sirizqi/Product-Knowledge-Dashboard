import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

const faviconFiles = ['favicon.ico', 'favicon-32.png', 'favicon.svg', 'apple-touch-icon.png']

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'version-favicon-urls',
    transformIndexHtml(html) {
      for (const file of faviconFiles) {
        const bytes = readFileSync(new URL(`./public/${file}`, import.meta.url))
        const version = createHash('sha256').update(bytes).digest('hex').slice(0, 12)
        html = html.replace(`href="/${file}"`, `href="/${file}?v=${version}"`)
      }
      return html
    },
  }],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    proxy: {
      '/api': {
        target: process.env.CHAT_BACKEND_URL ?? 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
