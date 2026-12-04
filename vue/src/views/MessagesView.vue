<template>
  <div class="page">
    <div class="box">
      <Icon name="bell" class="ico" />
      <h1 class="title">消息中心</h1>
      <p class="desc">
        站内消息（聊天、私信、通知）统一由 Neko 消息管理收发，本站的通知也会推送到那边。
      </p>
      <mdui-button variant="filled" class="go" @click="openCenterMessages">
        打开 Neko 消息
        <Icon slot="icon" name="link" />
      </mdui-button>
    </div>
  </div>
</template>

<script setup>
import { onMounted } from 'vue'
import Icon from '../components/Icon.vue'
import { useSession } from '../composables/useSession'

/* 地址由服务端配置给出（openCenterMessages 内部拼），前端不写死域名 */
const { openCenterMessages } = useSession()

/* 进这个页面就直接把第三方消息中心在新标签页打开，本页只做兜底说明 */
onMounted(openCenterMessages)
</script>

<style scoped>
.page {
  min-height: 100%;
  display: grid;
  place-items: center;
  padding: 24px;
}

.box {
  max-width: 420px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  text-align: center;
}

.ico {
  font-size: 40px;
  color: rgb(var(--mdui-color-primary));
}

.title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface));
}

.desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.go {
  margin-top: 6px;
  --shape-corner: 10px;
}
</style>
