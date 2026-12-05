<!--
  HomeClock —— 主页顶部留白区的时钟 / 天气
  ------------------------------------------------------------------
  时间每秒走，天气每 10 分钟拉一次（Open-Meteo，不用 key）。
  城市固定成常量，换地方改 CITY 就行。
-->
<template>
  <div class="clock">
    <p class="time">{{ time }}</p>

    <p class="date">
      {{ date }}
      <span class="dot">·</span>
      {{ weekday }}
    </p>

    <p v-if="weather" class="weather">
      <span class="city">{{ city }}</span>
      <svg class="wx" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <template v-if="weather.glyph === 'sun'">
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 3.2v2M12 18.8v2M3.2 12h2M18.8 12h2M6 6l1.4 1.4M16.6 16.6 18 18M18 6l-1.4 1.4M7.4 16.6 6 18" />
        </template>

        <template v-else-if="weather.glyph === 'partly'">
          <circle cx="9" cy="9" r="3.1" />
          <path d="M9 3.4v1.6M3.4 9h1.6M5 5l1.1 1.1M13 5l-1.1 1.1" />
          <path d="M10 19h7.2a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.4 1.1A2.9 2.9 0 0 0 10 19z" />
        </template>

        <template v-else-if="weather.glyph === 'cloud'">
          <path d="M7 18h10a4 4 0 0 0 .3-8 5.6 5.6 0 0 0-10.8 1.3A3.3 3.3 0 0 0 7 18z" />
        </template>

        <template v-else-if="weather.glyph === 'fog'">
          <path d="M5 8h14M4 12h16M6 16h12" />
        </template>

        <template v-else-if="weather.glyph === 'rain'">
          <path d="M7 15h10a3.8 3.8 0 0 0 .3-7.6 5.4 5.4 0 0 0-10.4 1.2A3.2 3.2 0 0 0 7 15z" />
          <path d="M8.6 18l-.8 2M12.4 18l-.8 2M16.2 18l-.8 2" />
        </template>

        <template v-else-if="weather.glyph === 'snow'">
          <path d="M7 15h10a3.8 3.8 0 0 0 .3-7.6 5.4 5.4 0 0 0-10.4 1.2A3.2 3.2 0 0 0 7 15z" />
          <path d="M9 18.4v1.6M8.2 19.2h1.6M15 18.4v1.6M14.2 19.2h1.6" />
        </template>

        <template v-else>
          <path d="M7 14h10a3.8 3.8 0 0 0 .3-7.6 5.4 5.4 0 0 0-10.4 1.2A3.2 3.2 0 0 0 7 14z" />
          <path d="m13 16-2.4 3.4h2.8L11 23" />
        </template>
      </svg>

      <b class="temp">{{ weather.temp }}°</b>
      <span class="wx-text">{{ weather.text }}</span>
      <span class="range">{{ weather.min }}~{{ weather.max }}°</span>
    </p>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

/* 城市：佛山。换城市改这两行就行（名称 / 纬度 / 经度） */
const CITY = { name: '佛山', lat: 23.02, lon: 113.12 }
const city = CITY.name

const WEATHER_URL =
  `https://api.open-meteo.com/v1/forecast?latitude=${CITY.lat}&longitude=${CITY.lon}` +
  '&current=temperature_2m,weather_code' +
  '&daily=weather_code,temperature_2m_max,temperature_2m_min' +
  '&timezone=Asia%2FShanghai&forecast_days=1'

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

/* ---------- 时间 ---------- */
const now = ref(new Date())
let tick = 0

const time = computed(() => {
  const d = now.value
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
})

const date = computed(() => `${now.value.getMonth() + 1}月${now.value.getDate()}日`)
const weekday = computed(() => WEEKDAYS[now.value.getDay()])

/* ---------- 天气 ----------
   请求一次就落 localStorage，缓存没到期绝不再发请求（防止刷新页面把接口刷爆）。
   想过期就删掉这条存储：localStorage.removeItem('kehub:weather:v1') */
const CACHE_KEY = 'kehub:weather:v1'
const TTL = 30 * 60 * 1000

const weather = ref(null)

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const o = JSON.parse(raw)
    if (!o || !o.data) return null
    return { data: o.data, fresh: Date.now() - Number(o.at || 0) < TTL }
  } catch {
    return null
  }
}

function writeCache(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data }))
  } catch {
    // 隐私模式 / 存储满了：不缓存也不影响显示
  }
}

/** WMO 天气码 → 中文 + 图形 */
function describe(code) {
  const c = Number(code)
  if (c === 0) return { text: '晴', glyph: 'sun' }
  if (c === 1) return { text: '少云', glyph: 'partly' }
  if (c === 2) return { text: '多云', glyph: 'partly' }
  if (c === 3) return { text: '阴', glyph: 'cloud' }
  if (c === 45 || c === 48) return { text: '雾', glyph: 'fog' }
  if (c >= 51 && c <= 57) return { text: '毛毛雨', glyph: 'rain' }
  if (c === 61) return { text: '小雨', glyph: 'rain' }
  if (c === 63) return { text: '中雨', glyph: 'rain' }
  if (c === 65) return { text: '大雨', glyph: 'rain' }
  if (c === 66 || c === 67) return { text: '冻雨', glyph: 'rain' }
  if (c >= 71 && c <= 77) return { text: '雪', glyph: 'snow' }
  if (c === 80) return { text: '阵雨', glyph: 'rain' }
  if (c === 81) return { text: '强阵雨', glyph: 'rain' }
  if (c === 82) return { text: '暴雨', glyph: 'rain' }
  if (c === 85 || c === 86) return { text: '阵雪', glyph: 'snow' }
  if (c >= 95) return { text: '雷阵雨', glyph: 'storm' }
  return { text: '未知', glyph: 'cloud' }
}

async function pullWeather() {
  try {
    const r = await fetch(WEATHER_URL)
    if (!r.ok) return
    const j = await r.json()
    const code = j.current?.weather_code ?? j.daily?.weather_code?.[0]
    const d = describe(code)
    const data = {
      temp: Math.round(j.current.temperature_2m),
      min: Math.round(j.daily.temperature_2m_min[0]),
      max: Math.round(j.daily.temperature_2m_max[0]),
      text: d.text,
      glyph: d.glyph
    }
    weather.value = data
    writeCache(data)
  } catch {
    // 拉不到就沿用缓存（没有缓存就只显示时间），不弹任何提示
  }
}

onMounted(() => {
  tick = window.setInterval(() => (now.value = new Date()), 1000)

  // 先把缓存贴上去，避免每次进来先空一下；没到期就直接结束，不发请求
  const c = readCache()
  if (c) weather.value = c.data
  if (!c || !c.fresh) pullWeather()
})

onBeforeUnmount(() => {
  if (tick) window.clearInterval(tick)
})
</script>

<style scoped>
.clock {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.time {
  margin: 0;
  font-size: 44px;
  line-height: 1.1;
  font-weight: 700;
  letter-spacing: -0.5px;
  font-variant-numeric: tabular-nums;
  color: var(--mi-color-on-surface);
}

.date {
  margin: 0;
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
}

.dot {
  opacity: 0.5;
}

.weather {
  margin: 8px 0 0;
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--mi-color-on-surface);
}

.city {
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
}

.wx {
  width: 24px;
  height: 24px;
  flex: none;
  color: var(--mi-color-on-surface-variant);
}

.temp {
  font-size: 20px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.wx-text {
  font-size: 13px;
  color: var(--mi-color-on-surface);
}

.range {
  margin-left: 2px;
  font-size: 12px;
  color: var(--mi-color-on-surface-variant);
  font-variant-numeric: tabular-nums;
}
</style>
