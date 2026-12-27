import { defineConfig, loadEnv } from 'vite'
import { resolve } from 'node:path'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  if ((url || key) && (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url || '') ||
      !key?.startsWith('sb_publishable_'))) {
    throw Error('Cần URL Supabase và publishable key. Không dùng khóa bí mật.')
  }
  return {
    base: './',
    build: {
      rollupOptions: {
        input: {student: resolve('index.html'), admin: resolve('admin.html')},
      },
    },
  }
})
