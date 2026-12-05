import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

/** 后端地址，默认本机 8897 */
const API = process.env.VITE_API_TARGET || 'http://localhost:8897'

export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          /* mdui 是 Web Components（真自定义元素），必须告诉编译器别当 Vue 组件处理。
             不配的话 Vue 会把 <mdui-text-field> 当组件，v-model 被编译成
             modelValue / update:modelValue —— mdui 不认这套，输入框里的值
             永远同步不回组件（表现为搜索、防抖全部失效，且没有任何报错）。 */
          isCustomElement: (tag) => tag.startsWith('mdui-')
        }
      }
    })
  ],
  base: '/',
  // 开发时把接口和上传文件转给 server.js（8897），生产是同源不需要。
  // 想指向别的后端实例：VITE_API_TARGET=http://localhost:8898 npm run dev
  server: {
    // 默认只绑 ::1，浏览器走 127.0.0.1 会「打不开」；双栈监听两个地址都能进
    host: '::',
    strictPort: true,
    proxy: {
      '/api': API,
      '/files': API,
      // 市场脚本（/market/xxx，强制下载）
      '/market': API
    }
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets'
  }
})
