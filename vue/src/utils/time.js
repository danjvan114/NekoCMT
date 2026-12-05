/* 时间格式化。列表、消息、下载记录都要用，统一放这里 */

const MIN = 60000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

function ms(ts) {
  return typeof ts === 'number' ? ts : new Date(ts).getTime()
}

/** 相对时间：刚刚 / N 分钟前 / N 小时前 / N 天前 / N 个月前 / N 年前 */
export function fromNow(ts) {
  const t = ms(ts)
  if (!Number.isFinite(t)) return ''
  const diff = Date.now() - t
  if (diff < MIN) return '刚刚'
  if (diff < HOUR) return `${Math.floor(diff / MIN)} 分钟前`
  if (diff < DAY) return `${Math.floor(diff / HOUR)} 小时前`
  if (diff < 30 * DAY) return `${Math.floor(diff / DAY)} 天前`
  if (diff < 365 * DAY) return `${Math.floor(diff / (30 * DAY))} 个月前`
  return `${Math.floor(diff / (365 * DAY))} 年前`
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** 分组标题：今天 / 昨天 / N 天前 / 2026年10月6日 */
export function dayLabel(ts) {
  const d = new Date(ms(ts))
  if (Number.isNaN(d.getTime())) return ''
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / DAY)
  if (days <= 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 30) return `${days} 天前`
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
}

/** 绝对日期：2026年10月6日 */
export function dateLabel(ts) {
  const d = new Date(ms(ts))
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
}

/** 绝对日期 + 时分：2026年10月6日 14:30 */
export function dateTimeLabel(ts) {
  const d = new Date(ms(ts))
  if (Number.isNaN(d.getTime())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 字节数：1.2 MB / 340 KB */
export function fileSize(n) {
  const b = Number(n) || 0
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`
  return `${(b / 1024 / 1024).toFixed(1)} MB`
}
