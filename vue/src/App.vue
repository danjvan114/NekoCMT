<template>
  <router-view />
</template>

<script setup>
import { initTheme } from './composables/useTheme'
import { bootstrap } from './composables/useSession'

/* 默认主题 + 种子色只在这里设一次，之后由顶栏的月亮按钮和设置页的「外观」改。
   两处各设一次会互相覆盖（刷新后设置页改的主题又被打回默认）。 */
initTheme()

/* 启动会话：有 token 就拉当前用户 + 未读数，没有就是未登录状态。
   未登录时点头像会弹「扫码 / 密码」，走用户中心（Neko SSO）授权。 */
bootstrap()
</script>
