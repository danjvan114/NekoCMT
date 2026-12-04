/**
 * 主题切换（setTheme / setColorScheme 两个函数，签名与原来的 mdui 一致，
 * 所以 composables/useTheme.js 只改 import 就行）
 *
 * 切主题只做一件事：在 <html> 上挂 mi-theme-light / mi-theme-dark / mi-theme-auto，
 * 具体颜色全在 styles/tokens.css 里，JS 不参与算色。
 * 换主题色只改 --mi-accent 一个变量，容器色由 CSS 的 color-mix 派生。
 */

const MODES = ['light', 'dark', 'auto']

function root() {
  return typeof document === 'undefined' ? null : document.documentElement
}

/** 白色还是黑色字，按强调色的亮度自动选，避免黄底白字看不清 */
function readableOn(hex) {
  const s = String(hex).replace(/^#/, '')
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s.slice(0, 6)
  if (!/^[0-9a-f]{6}$/i.test(full)) return '#ffffff'
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return l > 0.55 ? '#1a1a1a' : '#ffffff'
}

export function setTheme(mode) {
  const el = root()
  if (!el) return
  const m = MODES.includes(mode) ? mode : 'light'
  el.classList.remove('mi-theme-light', 'mi-theme-dark', 'mi-theme-auto')
  el.classList.add('mi-theme-' + m)
}

/** 换主题色：写 --mi-accent，顺带把对应的字色也定下来 */
export function setColorScheme(hex, options = {}) {
  const el = root()
  if (!el) return
  const v = String(hex || '').trim()
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)) return
  el.style.setProperty('--mi-accent', v)
  el.style.setProperty('--mi-on-accent', options.onAccent || readableOn(v))
}
