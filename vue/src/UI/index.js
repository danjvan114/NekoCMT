/**
 * 本站 UI 组件库入口
 *
 * 命名规则：mi- 前缀 + 短名，文件 / 导出 / 标签三者一一对应
 *   mi-btn.vue  →  MiBtn  →  <mi-btn>
 * 基础控件一律带前缀；业务组件（NkCard、TopBar 这类）不放这里。
 */

import MiBtn from './mi-btn.vue'
import MiInput from './mi-input.vue'
import MiDialog from './mi-dialog.vue'
import MiSelect from './mi-select.vue'
import MiProgress from './mi-progress.vue'
import MiMenu from './mi-menu.vue'
import MiTooltip from './mi-tooltip.vue'
import MiTabs from './mi-tabs.vue'
import MiSegmented from './mi-segmented.vue'

import './styles/tokens.css'

/** 注册表：加组件就在这里加一行 */
const COMPONENTS = {
  MiBtn,
  MiInput,
  MiDialog,
  MiSelect,
  MiProgress,
  MiMenu,
  MiTooltip,
  MiTabs,
  MiSegmented
}

export { MiBtn, MiInput, MiDialog, MiSelect, MiProgress, MiMenu, MiTooltip, MiTabs, MiSegmented }

export default {
  install(app) {
    for (const [name, comp] of Object.entries(COMPONENTS)) {
      app.component(name, comp)
    }
  }
}
