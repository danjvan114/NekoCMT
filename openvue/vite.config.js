import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

/** 开放平台后端默认 8900（server.js 一起起） */
const OPEN = process.env.OPEN_TARGET || 'http://localhost:8900'

export default defineConfig({
  plugins: [vue()],
  base: '/',
  server: {
    port: 5174,
    /* 默认只绑 ::1，浏览器走 127.0.0.1 就「打不开」；绑双栈两个地址都能进 */
    host: '::',
    strictPort: true,
    proxy: {
      /* /openapi/apps → 8900/api/open/apps，前端不用关心端口 */
      '/openapi': {
        target: OPEN,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/openapi/, '/api/open')
      }
    }
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets'
  }
})
