import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { readdirSync } from 'node:fs'

const root = process.cwd()

const pages = Object.fromEntries(
  readdirSync(root, { recursive: true })
    .filter((f) => f.endsWith('.html'))
    .filter((f) => !/(^|[\\/])(node_modules|dist)[\\/]/.test(f))
    .map((f) => [
      f.replace(/\.html$/, '').replace(/[\\/]/g, '-'),
      resolve(root, f),
    ])
)

export default defineConfig({
  build: {
    rollupOptions: {
      input: pages,
    },
  },
})