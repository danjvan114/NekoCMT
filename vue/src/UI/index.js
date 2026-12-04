/**
 * 本站 UI 组件库入口
 *
 * 命名规则：组件统一用 mi- 前缀 + 短名，文件、导出名、标签名三者一一对应：
 *   文件      mi-btn.vue
 *   导出      MiBtn
 *   标签      <mi-btn>
 * 基础控件（按钮 / 输入框 / 开关…）一律 mi- 开头；
 * 业务组件（卡片、顶栏这类带站点语义的）不加前缀，放 components/ 下。
 */

import MiBtn from './mi-btn.vue'

import './styles/tokens.css'

/** 注册表：加组件就在这里加一行 */
const COMPONENTS = {
  MiBtn
}

export { MiBtn }

export default {
  install(app) {
    for (const [name, comp] of Object.entries(COMPONENTS)) {
      app.component(name, comp)
    }
  }
}
