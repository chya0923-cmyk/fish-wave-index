import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'

// Copy backend-generated JSON into the Vite build output so GitHub Pages
// serves fresh data with the frontend bundle. Frontend never computes indices.
function copyDataPlugin(): Plugin {
  return {
    name: 'copy-fwi-data',
    apply: 'build',
    closeBundle() {
      const src = path.resolve(__dirname, '../public/data')
      const dest = path.resolve(__dirname, 'dist/data')
      if (fs.existsSync(src)) {
        fs.mkdirSync(dest, { recursive: true })
        const walk = (from: string, to: string) => {
          for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
            const s = path.join(from, entry.name)
            const d = path.join(to, entry.name)
            if (entry.isDirectory()) { fs.mkdirSync(d, { recursive: true }); walk(s, d) }
            else fs.copyFileSync(s, d)
          }
        }
        walk(src, dest)
      }
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), copyDataPlugin()],
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
})
