<template>
  <aside class="rail">
    <nav class="rail__nav">
      <button
        v-for="it in ITEMS"
        :key="it.key"
        class="rail__item"
        :class="{ 'is-active': active === it.key }"
        type="button"
        :title="it.label"
        @click="go(it.path)"
      >
        <Icon :name="it.icon" class="rail__icon" />
        <span class="rail__label">{{ it.label }}</span>
      </button>
    </nav>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from './Icon.vue'

const route = useRoute()
const router = useRouter()

/* 导航项。path 为空表示还没有对应页面，点了不跳转。
   加一项：往这里加一条即可。 */
const ITEMS = [
  { key: 'home', label: '首页', icon: 'home', path: '/' },
  { key: 'library', label: '内容库', icon: 'gamepad', path: '/library' },
  { key: 'community', label: '社区', icon: 'book', path: 'https://hub.kitter.cn' }
]

/* 高亮跟着路由走。
   个人页面（消息 / 收藏 / 下载 / 主页 / 设置）的入口在顶栏，不在这里，
   所以那些路由下侧栏不亮任何一项 —— 别让它默认落回「首页」 */
const active = computed(() =>
  ITEMS.some((it) => it.key === route.name) ? route.name : ''
)

function go(path) {
  if (!path) return
  /* 社区是站外地址，不能走 router.push，否则会被当成站内路径 */
  if (/^https?:\/\//.test(path)) {
    window.open(path, '_blank', 'noopener')
    return
  }
  if (route.path !== path) router.push(path)
}
</script>

<style scoped>
/* 窄竖栏：图标在上、文字在下，一列排下来 */
.rail {
  width: 76px;
  flex: none;
  overflow-y: auto;
  padding: 12px 8px;
  background: var(--mi-color-surface);
  border-right: 1px solid var(--mi-color-outline-variant);
  font-family: var(--mi-font);
}

.rail__nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.rail__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: 100%;
  padding: 10px 2px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--mi-color-on-surface-variant);
  font: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.rail__item:hover {
  background: color-mix(in srgb, var(--mi-color-on-surface) 6%, transparent);
  color: var(--mi-color-on-surface);
}

.rail__item.is-active {
  background: var(--mi-color-primary-container);
  color: var(--mi-color-on-primary-container);
}

.rail__icon {
  font-size: 21px;
  flex: none;
}

.rail__label {
  font-size: 11px;
  line-height: 1;
  letter-spacing: 0.2px;
  white-space: nowrap;
}

/* 窄屏再收一档，只留图标 */
@media (max-width: 720px) {
  .rail {
    width: 60px;
    padding: 10px 6px;
  }
  .rail__label {
    display: none;
  }
  .rail__item {
    padding: 11px 2px;
  }
}
</style>
