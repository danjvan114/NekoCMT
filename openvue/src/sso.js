/* 主站同一套用户中心授权地址。
   配置（host / 回跳 / 字段）由 openserver 转发主站 /api/sso/config 得到，
   前端只负责拼参数，不硬编码任何域名。 */
import { api } from './api'

/* 主站 goLogin 里写死的头图参数，保持一致 */
const SSO_IMG = 'https://pan2.pgrm.top/pic/epg2.png'

let cfgCache = null

/** 标准 base64，先转 UTF-8 字节，和主站 useSession 里的实现一致 */
export function b64(str) {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
}

export async function resetSsoConfig() {
  cfgCache = null
}

/** @param {'qr'|'at'} mode qr = 扫码，at = 账号密码 */
export async function ssoUrl(mode = 'at') {
  if (!cfgCache) cfgCache = await api.ssoConfig()
  const c = cfgCache
  const path = mode === 'qr' ? c.modes.qr : c.modes.at
  return (
    `${c.host}${path}` +
    `?backurl=${encodeURIComponent(b64(c.callback))}` +
    `&info=${encodeURIComponent(b64(JSON.stringify(c.fields || [])))}` +
    `&img=${encodeURIComponent(SSO_IMG)}`
  )
}
