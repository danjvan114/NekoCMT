import { ref } from 'vue'

/* 默认背景：每日风景图。
   只用「直接吐图片」的接口（<img> 加载，不需要 CORS），挨个试，谁先加载成功用谁。
   2026-12-04 用 curl 实测：前两个返回 200 + 图片本体，其它常见必应图床
   （dujin / bing.img.run / alcy.cc/bing / btstu / oioweb …）已经全挂或 TLS 不通。
   这里缓存的是「哪个接口能用」，不是图片地址 —— 接口本身 302 到当天的图。 */
const KEY = 'kehub.bg.daily'

const PROVIDERS = [
  'https://bing.ee123.net/img/', // 必应每日图，302 到 cn.bing.com 的 1920×1080 jpg，CORS *
  'https://t.alcy.cc/fj', // 随机风景（webp），必应挂了时的兜底
  'https://t.alcy.cc/pc' // 再兜一层：随机 PC 壁纸
]

const dailyImage = ref('')
let started = false

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

function readCache() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || 'null')
    return o && o.date === today() && o.url ? o.url : ''
  } catch {
    return ''
  }
}

function writeCache(url) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ date: today(), url }))
  } catch {
    /* 隐私模式写不进就算了 */
  }
}

/** 预载，成功才算数 —— 接口挂了就当这张不存在 */
function load(url) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(url)
    img.onerror = reject
    img.src = url
  })
}

async function boot() {
  const cached = readCache()
  if (cached) {
    try {
      dailyImage.value = await load(cached)
      return
    } catch {
      /* 缓存那条已经失效，往下重新找 */
    }
  }

  for (const url of PROVIDERS) {
    try {
      dailyImage.value = await load(url)
      writeCache(url)
      return
    } catch {
      /* 换下一个 */
    }
  }
  /* 全挂了就保持空，页面回落到原来的纯黑幕 */
}

export function useDailyBg() {
  if (!started) {
    started = true
    boot()
  }
  return { dailyImage }
}
