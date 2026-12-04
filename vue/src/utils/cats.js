/* 作品分类。key 和 api/work.js 的 CATS 一一对应，中文名只在这里维护一份 */

export const CATS = [
  { key: 'game', label: '游戏', icon: 'gamepad' },
  { key: 'anim', label: '动画', icon: 'video' },
  { key: 'story', label: '故事', icon: 'book' },
  { key: 'music', label: '音乐', icon: 'audio' },
  { key: 'draw', label: '绘画', icon: 'palette' },
  { key: 'math', label: '数学', icon: 'chart' },
  { key: 'science', label: '科学', icon: 'shapes' },
  { key: 'other', label: '其他', icon: 'box' }
]

const MAP = Object.fromEntries(CATS.map((c) => [c.key, c]))

/** key → 中文名，认不出来就原样返回（别显示成空白） */
export function catLabel(key) {
  return (MAP[key] && MAP[key].label) || key || '未分类'
}

export function catIcon(key) {
  return (MAP[key] && MAP[key].icon) || 'box'
}
