import { createApp } from 'vue'
import App from './App.vue'
import router from './router'

// 全局重置（清掉 body 默认 margin，避免 #app 四周出现空隙）
import './styles/reset.css'

// 本站自建 UI 组件库：全局注册 mi-* 组件并注入设计令牌
import UI from './UI'

// 主题模式与配色统一在 composables/useTheme.js 里管，由 App.vue 调 initTheme() 应用。
// 别在这里再 setTheme / setColorScheme —— 两处都设会互相覆盖。

const app = createApp(App)
app.use(router)
app.use(UI)
app.mount('#app')
