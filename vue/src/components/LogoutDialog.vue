<template>
  <!-- 退出登录的二次确认。顶栏头像菜单和设置页都走它，
       状态和动作都在 useSession 里收口，这里只管画。 -->
  <mi-dialog
    v-model="logoutOpen"
    title="退出登录？"
    message="退出后要重新登录才能投稿、收藏和下载。"
  >
    <template #actions>
      <mi-btn class="cancel" variant="text" @click="closeLogout">取消</mi-btn>
      <mi-btn class="danger" :loading="logoutBusy" @click="confirm">
        {{ logoutBusy ? '退出中…' : '确认退出' }}
      </mi-btn>
    </template>
  </mi-dialog>
</template>

<script setup>
import { useRouter } from 'vue-router'
import { useSession } from '../composables/useSession'

const router = useRouter()
const { logoutOpen, logoutBusy, closeLogout, confirmLogout } = useSession()

async function confirm() {
  // 真的退出了才跳首页：失败（比如断网）就把弹窗留着，用户能重试
  if (await confirmLogout()) router.push('/')
}
</script>

<style scoped>
/* 取消按钮走中性灰：text 变体默认吃强调色，跟旁边的红按钮撞一起很难看 */
.cancel {
  --mi-color-primary: var(--mi-color-on-surface-variant);
}

/* mi-btn 没有 danger 变体，靠覆写主色把实心按钮染红 */
.danger {
  --mi-color-primary: var(--mi-color-error);
  --mi-color-on-primary: var(--mi-color-on-error);
}
</style>
