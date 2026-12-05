/**
 * 主题切换（setTheme / setColorScheme 两个函数，签名与原来的 mdui 一致，
 * 所以 composables/useTheme.js 只改 import 就行）
 *
 * 切主题只做一件事：在 <html> 上挂 mi-theme-light / mi-theme-dark / mi-theme-auto，
 * 具体颜色全在 styles/tokens.css 里，JS 不参与算色。
 *
 * 主题色只有一个种子（--mi-accent-light / --mi-accent-dark 由它派生）：
 * 同一个种子在高亮深底上好看，压到白底上就糊成一片，
 * 所以这里把种子拆成两版 —— 浅色那版往黑里压到够对比，深色那版往白里提到够对比。
 */

const MODES = ['light', 'dark', 'auto']

/** 对比度目标：浅色底压到自己 surface（#fafafa）上，深色底压到 #121311 上 */
const LIGHT_BG = '#fafafa'
const DARK_BG = '#121311'
const LIGHT_TARGET = 5
const DARK_TARGET = 7

function root() {
  return typeof document === 'undefined' ? null : document.documentElement
}

/* ---------- 颜色小工具 ---------- */

function parse(hex) {
  const s = String(hex).replace(/^#/, '')
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s.slice(0, 6)
  if (!/^[0-9a-f]{6}$/i.test(full)) return null
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16))
}

function toHex(rgb) {
  return '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')
}

/** sRGB 单通道线性化 */
function lin(c) {
  const v = c / 255
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
}

function luminance(rgb) {
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])
}

function contrast(a, b) {
  const l1 = luminance(a)
  const l2 = luminance(b)
  const hi = Math.max(l1, l2)
  const lo = Math.min(l1, l2)
  return (hi + 0.05) / (lo + 0.05)
}

/** 线性插值：t=0 是 a，t=1 是 b */
function mix(a, b, t) {
  return a.map((v, i) => v + (b[i] - v) * t)
}

const BLACK = [0, 0, 0]
const WHITE = [255, 255, 255]

/**
 * 朝目标色混，直到和底色对比度够。t 从 0 开始按 5% 递增，
 * 最多走到 100%（全黑 / 全白），保证一定能落到一版能看的颜色上。
 */
function tune(seed, toward, bg, target) {
  const bgRgb = parse(bg)
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const c = mix(seed, toward, t)
    if (contrast(c, bgRgb) >= target) return c
  }
  return toward
}

/** 白色还是黑色字，按强调色的亮度自动选，避免黄底白字看不清 */
function readableOn(rgb) {
  return luminance(rgb) > 0.35 ? '#1a1a1a' : '#ffffff'
}

export function setTheme(mode) {
  const el = root()
  if (!el) return
  const m = MODES.includes(mode) ? mode : 'light'
  el.classList.remove('mi-theme-light', 'mi-theme-dark', 'mi-theme-auto')
  el.classList.add('mi-theme-' + m)
}

/** 换主题色：一个种子拆成深浅两版，各自写进对应变量 */
export function setColorScheme(hex) {
  const el = root()
  if (!el) return
  const seed = parse(hex)
  if (!seed) return

  /* 浅色：往黑里压；深色：往白里提。种子本来就够深 / 够亮时 t=0，原样用 */
  const light = tune(seed, BLACK, LIGHT_BG, LIGHT_TARGET)
  const dark = tune(seed, WHITE, DARK_BG, DARK_TARGET)

  el.style.setProperty('--mi-accent-light', toHex(light))
  el.style.setProperty('--mi-accent-dark', toHex(dark))
  el.style.setProperty('--mi-on-accent-light', readableOn(light))
  el.style.setProperty('--mi-on-accent-dark', readableOn(dark))
}
