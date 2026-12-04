/* ===================== 设置页的开关（本地持久化） =====================
   这些开关目前只是「记个偏好」，还没接到具体行为上；但至少要能在刷新之后
   留在原位 —— 之前它们是个纯内存的 reactive，一刷新全部回到默认值。

   存 localStorage 而不是服务端：它们是设备/界面层面的偏好，
   换台机器本来就该重新设一遍，没必要进数据库、也没必要联网才能读。 */

const KEY = 'kehub.prefs'

/** 读一份存过的偏好。读不出来 / 被改坏 / 隐私模式 → 返回 {}（等于全用默认值） */
export function loadPrefs() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return {}
    const obj = JSON.parse(raw)
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {}
  } catch {
    return {}
  }
}

/**
 * 把存过的值盖到默认值上。
 * 只认 defaults 里有的键、且值必须是布尔 —— 挡住脏数据、以及
 * 旧版本遗留 / 手改出来的陌生键（它们会污染 reactive 并一起被写回去）。
 */
export function mergePrefs(defaults, saved) {
  const out = { ...defaults }
  for (const k of Object.keys(defaults)) {
    if (typeof saved[k] === 'boolean') out[k] = saved[k]
  }
  return out
}

export function savePrefs(obj) {
  try {
    localStorage.setItem(KEY, JSON.stringify(obj))
  } catch {
    /* 存不进去就算了，别把界面搞崩 */
  }
}
