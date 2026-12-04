import { ref, computed } from 'vue'
import { setTheme as applyTheme, setColorScheme as applyColorScheme } from '../UI/dist/mdui.esm.js'

/* ===================== 主题（全局单例） =====================
   顶栏那个月亮/太阳按钮和设置页的「主题 / 主题色」是同一个状态，
   所以放在模块作用域里 —— 组件里各写一份 ref 的话两边会不同步：
   在设置页改成深色，顶栏的图标却还是月亮。                    */

/** 默认主题模式：'light' | 'dark' | 'auto' */
export const DEFAULT_THEME = 'light'

/** 默认种子色，mdui 据此推导整套 Material You 配色 */
export const DEFAULT_SEED = '#BDFB0E'

/** 额外的自定义色（会生成 --mdui-color-brand） */
const CUSTOM_COLORS = [{ name: 'brand', value: '#00a1ff' }]

const MODES = ['light', 'dark', 'auto']

/* ===================== 存哪儿 =====================
   主题和配色跟「这台设备上的这个人」有关，不进数据库，就放 localStorage。
   ⚠️ index.html 里有一段内联脚本要提前套主题类（不然深色模式刷新会闪一下白），
   它硬编码了 THEME_KEY 的值 —— 改键名记得两边一起改（那边是普通脚本，没法 import）。 */
export const THEME_KEY = 'kehub.theme'
export const COLOR_KEY = 'kehub.color'

function read(key) {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    /* 隐私模式下 localStorage 会抛，当成没存过 */
    return ''
  }
}

function write(key, val) {
  try {
    if (val) localStorage.setItem(key, val)
    else localStorage.removeItem(key)
  } catch {
    /* 同上：存不进去就算了，别把界面搞崩 */
  }
}

/** 只认 light / dark / auto，别的一律回默认（localStorage 是用户能随手改的） */
export function normalizeTheme(v) {
  return MODES.includes(v) ? v : DEFAULT_THEME
}

/** 只认 #rgb / #rrggbb / #rrggbbaa，其它（含空）一律回默认种子色 */
export function normalizeColor(v) {
  const s = String(v || '').trim()
  return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) ? s : DEFAULT_SEED
}

const theme = ref(DEFAULT_THEME)
/** 当前种子色 */
const color = ref(DEFAULT_SEED)

/* 'auto' 时界面实际是深是浅由系统决定，这里跟着媒体查询走 */
const mq = window.matchMedia('(prefers-color-scheme: dark)')
const systemDark = ref(mq.matches)
mq.addEventListener('change', (e) => {
  systemDark.value = e.matches
})

/** 界面此刻实际是不是深色（'auto' 会解析成真实的浅 / 深） */
const isDark = computed(
  () => theme.value === 'dark' || (theme.value === 'auto' && systemDark.value)
)

/** 把一份配色应用上去 */
function applyColor(hex) {
  applyColorScheme(hex, { customColors: CUSTOM_COLORS })
}

/** 在 App.vue 里调一次：把「上次存过的」主题和配色应用上去。
 *  以前这里是无条件写默认值，等于每次刷新都把设置打回原形。 */
export function initTheme() {
  theme.value = normalizeTheme(read(THEME_KEY))
  color.value = normalizeColor(read(COLOR_KEY))
  applyTheme(theme.value)
  applyColor(color.value)
}

export function useTheme() {
  function setTheme(next) {
    const v = normalizeTheme(next)
    theme.value = v
    write(THEME_KEY, v)
    applyTheme(v)
  }

  /** 传种子色 hex */
  function setColor(hex) {
    const v = normalizeColor(hex)
    color.value = v
    write(COLOR_KEY, v)
    applyColor(v)
  }

  return { theme, color, isDark, setTheme, setColor }
}
