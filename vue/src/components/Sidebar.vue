<template>
  <aside class="sidebar">
    <nav class="nav">
      <mdui-list class="list">
        <mdui-list-item
          v-for="it in ITEMS"
          :key="it.key"
          rounded
          :active="active === it.key"
          @click="go(it.path)"
        >
          <Icon slot="icon" :name="it.icon" class="ico" />
          {{ it.label }}
        </mdui-list-item>
      </mdui-list>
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
  { key: 'market', label: '市场', icon: 'box', path: '/market' },
  { key: 'community', label: '社区', icon: 'book', path: 'https://hub.kitter.cn' }
]

/* 高亮跟着路由走。
   个人页面（消息 / 收藏 / 下载 / 主页 / 设置）的入口在顶栏，不在这里，
   所以那些路由下侧栏不亮任何一项 —— 别让它默认落回「首页」 */
const active = computed(() =>
  ITEMS.some((it) => it.key === route.name) ? route.name : ''
)

function go(path) {
  if (path && route.path !== path) router.push(path)
}
</script>

<style scoped>
/* 颜色全部走 mdui 设计令牌（mdui-list-item 的 active 态用的就是
   secondary-container / on-secondary-container，和这里一致）。
   注意：mdui 的颜色变量是 RGB 三元组，必须包一层 rgb() */
.sidebar {
  width: 220px;
  flex: none;
  overflow-y: auto;
  padding: 8px 16px 32px;
  background: rgb(var(--mdui-color-surface));
  font-size: 14px;
}

/* mdui-list 自带内边距，这里归零自己控 */
.list {
  padding: 0;
}

/* 圆角走组件级变量（不带 mdui- 前缀）。
   高度改不了：min-height: 3.5rem 写在内层 .preset 上，组件既没暴露 part
   也没有对应变量，外面写 min-height 是无效的（实测仍是 56px），就按 Material 默认来 */
.list mdui-list-item {
  --shape-corner-rounded: 10px;
}

.ico {
  font-size: 20px;
}
</style>
