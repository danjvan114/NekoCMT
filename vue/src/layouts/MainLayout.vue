<template>
  <div class="layout">
    <!-- 顶栏：整页宽度 -->
    <TopBar />

    <!-- 主体：侧栏 + 视图出口 -->
    <div class="body">
      <Sidebar />

      <main class="main">
        <router-view />
      </main>
    </div>

    <!-- 登录方式选择（扫码 / 密码）。放外壳里，顶栏和路由守卫都能唤起它 -->
    <LoginDialog />

    <!-- 退出登录的二次确认。顶栏头像菜单和设置页两个入口共用这一个 -->
    <LogoutDialog />
  </div>
</template>

<script setup>
import TopBar from '../components/TopBar.vue'
import Sidebar from '../components/Sidebar.vue'
import LoginDialog from '../components/LoginDialog.vue'
import LogoutDialog from '../components/LogoutDialog.vue'
</script>

<style scoped>
/* 应用外壳：整页不滚，滚动交给内部区域 */
.layout {
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
}

.body {
  flex: 1;
  min-height: 0;
  display: flex;
}

.main {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
}
</style>
