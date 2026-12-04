<template>
  <!-- 退出登录的二次确认。顶栏头像菜单和设置页都走它，
       所以状态和动作都在 useSession 里收口，这里只管画。
       动效跟登录方式选择框保持一致：PCL2 启动器那套。 -->
  <mdui-dialog
    class="logout-dialog"
    animation="pcl"
    :open="logoutOpen"
    headline="退出登录？"
    description="退出后要重新登录才能投稿、收藏和下载。"
    @closed="closeLogout"
  >
    <mdui-button slot="action" variant="text" @click="closeLogout">取消</mdui-button>
    <mdui-button
      slot="action"
      variant="filled"
      class="danger-btn"
      :disabled="logoutBusy"
      @click="confirm"
    >
      {{ logoutBusy ? '退出中…' : '确认退出' }}
    </mdui-button>
  </mdui-dialog>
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
.logout-dialog {
  --shape-corner: 20px;
}

/* mdui-button 没有 danger 变体，靠覆写主色把 filled 按钮染红 */
.danger-btn {
  --shape-corner: 9px;
  --mdui-color-primary: var(--mdui-color-error);
  --mdui-color-on-primary: var(--mdui-color-on-error);
}
</style>
