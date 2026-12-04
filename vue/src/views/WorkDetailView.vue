<template>
  <div class="page">
    <!-- 面包屑 -->
    <nav class="crumbs">
      <RouterLink class="crumb" to="/">首页</RouterLink>
      <Icon class="crumb-sep" name="chevron" />
      <RouterLink class="crumb" :to="isJs ? '/market' : '/library'">{{ isJs ? '市场' : '内容库' }}</RouterLink>
      <Icon class="crumb-sep" name="chevron" />
      <span class="crumb cur">{{ work ? work.title : '作品' }}</span>
    </nav>

    <!-- 审核状态：只有作者本人看得到（别人访问没过审的作品会直接 404） -->
    <div v-if="audit" class="audit" :class="audit.kind">
      <Icon :name="audit.icon" class="audit-ico" />
      <div class="audit-txt">
        <b>{{ audit.title }}</b>
        <p>{{ audit.text }}</p>
      </div>
    </div>

    <!-- 加载 / 出错 -->
    <div v-if="loading" class="state">
      <span class="spinner" aria-hidden="true"></span>
      正在加载作品…
    </div>

    <div v-else-if="err" class="state is-err">
      <Icon class="state-ico" name="info" />
      <b>{{ err }}</b>
      <RouterLink class="back" to="/library">回内容库逛逛</RouterLink>
    </div>

    <div v-else class="cols">
      <!-- ===================== 左：主内容 ===================== -->
      <div class="main">
        <!-- ---------- 程序：应用商店式头部 ---------- -->
        <section v-if="isApp" class="store">
          <div class="store-hero" :class="{ 'has-cover': !!heroCover }" :style="heroStyle">
            <span class="store-icon">
              <img v-if="iconSrc" :src="iconSrc" :alt="work.title" @error="onCoverError" />
              <Icon v-else name="app" />
            </span>

            <div class="store-info">
              <h1 class="store-title">{{ work.title }}</h1>

              <p class="store-sub">
                {{ catLabel(work.cat) }}
                <span class="dot">·</span>
                {{ work.sender || '匿名作者' }}
                <span v-if="work.version" class="dot">·</span>
                <span v-if="work.version" class="ver-chip">{{ work.version }}</span>
                <span v-if="work.edited" class="dot">·</span>
                <span v-if="work.edited">已编辑</span>
              </p>

              <p class="store-metrics">
                <span class="metric"><Icon name="eye" />{{ work.views }} 次浏览</span>
                <span class="metric"><Icon name="heart" />{{ work.likes }} 个赞</span>
                <span class="metric"><Icon name="star" />{{ work.favs }} 收藏</span>
              </p>

              <p v-if="work.about" class="store-desc">{{ work.about }}</p>

              <div class="store-cta">
                <mdui-button variant="filled" class="cta" @click="openWork">
                  <Icon slot="icon" :name="work.url ? 'download' : 'link'" />
                  {{ work.url ? '下载' : '暂无下载地址' }}
                </mdui-button>
                <mdui-button variant="filled" class="cta" @click="share">
                  <Icon slot="icon" name="share" />
                  分享
                </mdui-button>
                <mdui-button v-if="isApp" variant="filled" class="cta" @click="openHistory">
                  <Icon slot="icon" name="history" />
                  历史记录
                </mdui-button>
              </div>
            </div>
          </div>

          <!-- 屏幕截图 -->
          <section v-if="work.shots.length" class="store-block">
            <h2 class="store-h2">屏幕截图</h2>
            <div class="shots">
              <button
                v-for="(s, i) in work.shots"
                :key="i"
                class="shot"
                type="button"
                @click="openShot(i)"
              >
                <img :src="s" alt="" loading="lazy" />
              </button>
            </div>
          </section>

          <!-- 说明 -->
          <section class="store-block">
            <h2 class="store-h2">说明</h2>
            <p v-if="work.about" class="store-text">{{ work.about }}</p>
            <p v-else class="store-text is-empty">作者还没有写说明。</p>

            <div v-if="work.tags.length" class="tags">
              <span v-for="t in work.tags" :key="t.name" class="tag">
                <span class="tag-mark" :style="{ background: t.color || '#9aa0a6' }" aria-hidden="true"></span>
                {{ t.name }}
              </span>
            </div>
          </section>

          <!-- 底部信息块 -->
          <section class="store-block">
            <div class="facts">
              <div class="fact">
                <span class="fact-k"><Icon name="briefcase" />发行商信息</span>
                <RouterLink class="fact-link" :to="`/profile?uid=${work.uid}`">
                  {{ work.sender || '匿名作者' }}
                </RouterLink>
                <span class="fact-link is-mute">UID {{ work.uid }}</span>
              </div>

              <div class="fact">
                <span class="fact-k"><Icon name="file" />作品信息</span>
                <span class="fact-link is-mute">分类：{{ catLabel(work.cat) }}</span>
                <span class="fact-link is-mute">发布于 {{ dateLabel(work.publishedAt) }}</span>
              </div>

              <div class="fact">
                <span class="fact-k"><Icon name="download" />下载地址</span>
                <a v-if="work.url" class="fact-link" :href="work.url" target="_blank" rel="noopener">
                  {{ work.url }}
                </a>
                <span v-else class="fact-link is-mute">作者还没填</span>
              </div>

              <div class="fact">
                <span class="fact-k"><Icon name="flag" />报告此作品</span>
                <button class="fact-btn" type="button" @click="report('违反平台政策')">报告违反平台政策</button>
                <button class="fact-btn" type="button" @click="report('含有违规内容')">报告含有违规内容</button>
              </div>
            </div>
          </section>
        </section>

        <!-- ---------- 市场脚本：只提供下载，绝不内嵌运行 ---------- -->
        <section v-else-if="isJs" class="script">
          <div class="script-card">
            <span class="script-ico"><Icon name="file" /></span>
            <div class="script-info">
              <b class="script-name">{{ work.fname || 'user.js' }}</b>
              <span class="script-size">{{ sizeText(work.size) }}</span>
            </div>
            <mdui-button variant="filled" class="script-dl" @click="downloadScript">
              <Icon slot="icon" name="download" />
              下载脚本
            </mdui-button>
          </div>
          <p class="script-tip">
            本平台只做收录，不对脚本内容负责；安装 / 运行前请自行审阅代码。
          </p>
        </section>

        <!-- ---------- 网页作品：大图 / iframe ---------- -->
        <template v-else>
          <div ref="stageEl" class="stage" :class="{ 'is-frame': showFrame }">
            <!-- 有作品地址就直接内嵌，大图被 iframe 顶掉。
                 ⚠️ sandbox 对【同源】作品故意不给 allow-same-origin：作品地址可能是
                 同源的（比如 /files/xxx/index.html），给了就等于把本站的 localStorage
                 交给第三方代码。
                 但【跨域】作品必须给：不给的话 iframe 是 opaque 源，第三方页面里读
                 localStorage / document.cookie 会抛 SecurityError，很多 React 应用
                 一进初始化就整页崩掉（典型报错就是 Cannot read properties of null
                 (reading 'body')）。跨域作品本来也拿不到本站的存储，放开没有额外风险。 -->
            <iframe
              v-if="showFrame"
              :key="frameKey"
              class="frame"
              :src="work.url"
              title="作品试玩"
              referrerpolicy="no-referrer"
              allow="autoplay; fullscreen; gamepad"
              :sandbox="frameSandbox"
            ></iframe>

            <template v-else>
              <img :src="coverSrc" :alt="work.title" @error="onCoverError" />
              <button class="play" type="button" @click="play">
                <Icon class="play-ico" name="play" />
                <span class="play-text">{{ playLabel }}</span>
              </button>
            </template>
          </div>

          <!-- 工具栏 -->
          <div class="tools">
            <template v-if="showFrame">
              <button class="tool" type="button" @click="toggleFull">
                <Icon :name="isFull ? 'collapse' : 'expand'" />
                {{ isFull ? '退出全屏' : '全屏' }}
              </button>
              <button class="tool" type="button" @click="reload">
                <Icon name="refresh" />
                重新加载
              </button>
            </template>

            <template v-else>
              <a class="tool" :href="officialUrl" target="_blank" rel="noopener">
                <Icon name="play" />
                打开作品
              </a>
              <button class="tool" type="button" @click="reload">
                <Icon name="refresh" />
                重新加载
              </button>
            </template>

            <a class="tool" :href="officialUrl" target="_blank" rel="noopener">
              <Icon name="link" />
              官方页面
            </a>
          </div>
        </template>

        <!-- ---------- 作者自己的操作 ---------- -->
        <div v-if="isMine" class="owner">
          <span class="owner-tag"><Icon name="shield" />这是你的作品</span>
          <div class="owner-acts">
            <mdui-button variant="outlined" class="own-btn" @click="editWork">
              <Icon slot="icon" name="pencil" />
              编辑信息
            </mdui-button>
            <mdui-button variant="text" class="own-btn danger" @click="askDelete">
              <Icon slot="icon" name="trash" />
              删除作品
            </mdui-button>
          </div>
        </div>

        <!-- ---------- 作者行 ---------- -->
        <div class="author-row">
          <RouterLink class="who" :to="`/profile?uid=${work.uid}`">
            <span class="ava">
              <img v-if="work.senderAvatar" :src="work.senderAvatar" alt="" />
              <template v-else>{{ authorChar }}</template>
            </span>
            <span class="who-text">
              <b class="who-name">
                {{ work.sender || '匿名作者' }}
                <span v-if="author && author.user.badge" class="who-badge">{{ author.user.badge }}</span>
              </b>
              <span class="who-sub">{{ fromNow(work.publishedAt) }}发布</span>
            </span>
          </RouterLink>

          <FollowButton
            :uid="work.uid"
            :followed="followed"
            @change="(r) => (followed = r.followed)"
          />
        </div>

        <!-- ---------- 标题 / 简介 / 标签 ---------- -->
        <section class="block">
          <h1 class="title">
            {{ work.title }}
            <span v-if="work.edited" class="edited">已编辑</span>
          </h1>

          <p v-if="work.about" class="about">{{ work.about }}</p>
          <p v-else class="about is-empty">作者还没有写简介。</p>

          <div v-if="work.tags.length" class="tags">
            <span v-for="t in work.tags" :key="t.name" class="tag">
              <span class="tag-mark" :style="{ background: t.color || '#9aa0a6' }" aria-hidden="true"></span>
              {{ t.name }}
            </span>
          </div>
        </section>

        <!-- ---------- 喜欢 / 收藏 / 评论 / 更多 ---------- -->
        <div class="acts">
          <button class="act" :class="{ on: liked }" type="button" @click="toggleLike">
            <Icon name="heart" />
            喜欢
            <b class="act-n">{{ work.likes }}</b>
          </button>

          <button class="act" :class="{ on: faved }" type="button" @click="toggleFav">
            <Icon name="star" />
            收藏
            <b class="act-n">{{ work.favs }}</b>
          </button>

          <a class="act" href="#comments">
            <Icon name="comment" />
            评论
            <b class="act-n">{{ work.comments }}</b>
          </a>

          <mdui-dropdown class="act-more" placement="bottom-end">
            <button slot="trigger" class="act is-icon" type="button" aria-label="更多">
              <Icon name="more" />
            </button>
            <mdui-menu class="more-menu">
              <mdui-menu-item @click="share">
                分享
                <Icon class="mi" slot="icon" name="share" />
              </mdui-menu-item>
              <mdui-menu-item @click="report()">
                举报
                <Icon class="mi" slot="icon" name="flag" />
              </mdui-menu-item>
            </mdui-menu>
          </mdui-dropdown>
        </div>

        <!-- ===================== 评论区 ===================== -->
        <section id="comments" class="block cmt-block">
          <div class="cmt-head">
            <h2 class="cmt-title">
              评论
              <span class="cmt-n">{{ comments.length }}</span>
            </h2>

            <mdui-segmented-button-group
              ref="sortEl"
              class="cmt-sort"
              selects="single"
              :value="sort"
              @change="syncSort"
            >
              <mdui-segmented-button value="hot">热评</mdui-segmented-button>
              <mdui-segmented-button value="new">最新</mdui-segmented-button>
              <mdui-segmented-button value="author">只看作者</mdui-segmented-button>
            </mdui-segmented-button-group>
          </div>

          <!-- 发评论 -->
          <div v-if="isLogin" class="cmt-form">
            <span class="ava sm">
              <img v-if="user.avatar" :src="user.avatar" alt="" />
              <template v-else>{{ myChar }}</template>
            </span>

            <div class="cmt-input">
              <textarea
                v-model="draft"
                class="ta"
                rows="2"
                maxlength="500"
                placeholder="说点什么…（Ctrl + Enter 发送）"
                @keydown.ctrl.enter.prevent="send"
              ></textarea>

              <div class="cmt-foot">
                <span class="hint">{{ draft.length }}/500</span>
                <mdui-button
                  variant="filled"
                  class="send"
                  :disabled="sending || !draft.trim()"
                  @click="send"
                >
                  <Icon slot="icon" name="send" />
                  发表
                </mdui-button>
              </div>
            </div>
          </div>

          <div v-else class="cmt-guest">
            <span>登录后就能评论了</span>
            <mdui-button variant="tonal" class="send" @click="openLogin">去登录</mdui-button>
          </div>

          <!-- 列表 -->
          <p v-if="!shownComments.length" class="cmt-empty">{{ emptyText }}</p>

          <ul v-else class="cmt-list">
            <li v-for="c in shownComments" :key="c.cid" class="cmt">
              <span class="ava sm">
                <img v-if="c.senderAvatar" :src="c.senderAvatar" alt="" />
                <template v-else>{{ charOf(c.sender) }}</template>
              </span>

              <div class="cmt-body">
                <div class="cmt-top">
                  <b class="cmt-name">{{ c.sender || '匿名' }}</b>
                  <span v-if="c.uid === work.uid" class="tag-author">作者</span>
                  <span class="cmt-time">{{ fromNow(c.at) }}</span>
                </div>

                <p class="cmt-text">{{ c.text }}</p>

                <button class="cmt-like" :class="{ on: c.liked }" type="button" @click="likeComment(c)">
                  <Icon name="heart" />
                  <span>{{ c.likes > 0 ? c.likes : '赞' }}</span>
                </button>
              </div>
            </li>
          </ul>
        </section>
      </div>

      <!-- ===================== 右：侧栏 ===================== -->
      <aside class="side">
        <!-- 关于作者 -->
        <section v-if="author" class="card">
          <h3 class="card-title">关于作者</h3>

          <RouterLink class="au" :to="`/profile?uid=${author.user.uid}`">
            <span class="ava lg">
              <img v-if="author.user.avatar" :src="author.user.avatar" alt="" />
              <template v-else>{{ charOf(author.user.nick) }}</template>
            </span>
            <span class="au-text">
              <b class="au-name">{{ author.user.nick }}</b>
              <span class="au-sign">{{ author.user.sign || '这个人还没有填写个性签名。' }}</span>
            </span>
          </RouterLink>

          <FollowButton
            class="au-follow"
            small
            :uid="author.user.uid"
            :followed="!!author.followed"
            @change="(r) => (author.followed = r.followed)"
          />

          <div class="au-stats">
            <span class="au-stat"><b>{{ author.stats.works }}</b>作品</span>
            <span class="au-stat"><b>{{ author.stats.followers }}</b>粉丝</span>
            <span class="au-stat"><b>{{ author.stats.following }}</b>关注</span>
          </div>
        </section>

        <!-- 稿件数据 -->
        <section class="card">
          <h3 class="card-title">稿件数据</h3>
          <ul class="data">
            <li class="data-row">
              <span class="data-k"><Icon name="eye" />浏览</span>
              <b class="data-v">{{ work.views }}</b>
            </li>
            <li class="data-row">
              <span class="data-k"><Icon name="heart" />点赞</span>
              <b class="data-v">{{ work.likes }}</b>
            </li>
            <li class="data-row">
              <span class="data-k"><Icon name="star" />收藏</span>
              <b class="data-v">{{ work.favs }}</b>
            </li>
            <li class="data-row">
              <span class="data-k"><Icon name="comment" />评论</span>
              <b class="data-v">{{ work.comments }}</b>
            </li>
          </ul>
        </section>

        <!-- 稿件来源 -->
        <section class="card">
          <h3 class="card-title">稿件来源</h3>
          <ul class="data">
            <li class="data-row">
              <span class="data-k"><Icon :name="catIcon(work.cat)" />分类</span>
              <b class="data-v">{{ catLabel(work.cat) }}</b>
            </li>
            <li class="data-row">
              <span class="data-k"><Icon name="app" />形态</span>
              <b class="data-v">{{ isApp ? '程序' : isJs ? '脚本' : '网页作品' }}</b>
            </li>
            <li class="data-row">
              <span class="data-k"><Icon name="calendar" />发布</span>
              <b class="data-v">{{ dateLabel(work.publishedAt) }}</b>
            </li>
          </ul>
        </section>

        <!-- 相关推荐 / 发现更多 -->
        <section v-if="related.length" class="card">
          <h3 class="card-title">{{ isApp ? '发现更多' : '相关推荐' }}</h3>
          <ul class="rel">
            <li v-for="r in related" :key="r.wid">
              <RouterLink class="rel-item" :to="`/work/${r.wid}`">
                <span class="rel-cover">
                  <img v-if="r.image" :src="r.image" alt="" loading="lazy" />
                </span>
                <span class="rel-text">
                  <b class="rel-title">{{ r.title }}</b>
                  <span class="rel-meta">
                    <Icon name="eye" />
                    {{ r.views }}
                    <span class="dot">·</span>
                    {{ r.sender }}
                  </span>
                </span>
              </RouterLink>
            </li>
          </ul>
        </section>
      </aside>
    </div>

    <!-- 删除二次确认 -->
    <mdui-dialog
      class="confirm"
      :open="confirmOpen"
      headline="删除这件作品？"
      description="删除后作品、评论、点赞和收藏都会一起消失，无法恢复。"
      @closed="confirmOpen = false"
    >
      <mdui-button slot="action" variant="text" @click="confirmOpen = false">取消</mdui-button>
      <mdui-button slot="action" variant="filled" class="danger-btn" @click="doDelete">确认删除</mdui-button>
    </mdui-dialog>

    <!-- 举报作品：选理由 + 补充说明，提交走 report/create -->
    <mdui-dialog
      class="report-dlg"
      :open="reportOpen"
      headline="举报这件作品"
      description="我们会核实后处理，感谢你帮忙维护社区。"
      @closed="reportOpen = false"
    >
      <div class="report-form">
        <mdui-radio-group ref="reportReasonsEl" class="report-reasons" :value="reportReason" @change="syncReportReason">
          <mdui-radio v-for="r in REPORT_REASONS" :key="r" :value="r">{{ r }}</mdui-radio>
        </mdui-radio-group>
        <mdui-text-field
          class="report-detail"
          rows="3"
          label="补充说明（可空）"
          v-model="reportDetail"
        ></mdui-text-field>
      </div>
      <mdui-button slot="action" variant="text" @click="reportOpen = false">取消</mdui-button>
      <mdui-button slot="action" variant="filled" :disabled="reportBusy" @click="submitReport">
        {{ reportBusy ? '提交中…' : '提交举报' }}
      </mdui-button>
    </mdui-dialog>

    <!-- 版本历史：程序作品的更新记录，支持按版本号搜索 -->
    <mdui-dialog
      class="hist-dlg"
      :open="historyOpen"
      headline="版本历史"
      @closed="historyOpen = false"
    >
      <div class="hist-body">
        <mdui-text-field
          class="hist-search"
          variant="outlined"
          clearable
          placeholder="搜索版本号，如 1.0"
          :value="verQ"
          @input="verQ = $event.target.value"
        >
          <Icon slot="end-icon" name="search" />
        </mdui-text-field>

        <!-- 当前版本 -->
        <div v-if="work && (work.version || work.verlog || work.url)" class="hist-cur">
          <div class="hist-head">
            <span class="hist-ver">{{ work.version || '未标注版本' }}</span>
            <span class="hist-badge">当前版本</span>
          </div>
          <p v-if="work.verlog" class="hist-note">{{ work.verlog }}</p>
          <div class="hist-acts">
            <a v-if="work.url" class="hist-dl" :href="work.url" target="_blank" rel="noopener">
              <Icon name="download" />下载
            </a>
            <span v-else class="hist-mute">没有下载地址</span>
          </div>
        </div>

        <!-- 历史版本 -->
        <div v-if="filteredVersions.length" class="hist-list">
          <div v-for="v in filteredVersions" :key="v.vid" class="hist-item">
            <div class="hist-head">
              <span class="hist-ver">{{ v.version || '未标注版本' }}</span>
              <span class="hist-date">{{ dateLabel(v.at) }}</span>
            </div>
            <p v-if="v.note" class="hist-note">{{ v.note }}</p>
            <div class="hist-acts">
              <a v-if="v.url" class="hist-dl" :href="v.url" target="_blank" rel="noopener">
                <Icon name="download" />下载
              </a>
              <span v-else class="hist-mute">没有下载地址</span>
            </div>
          </div>
        </div>
        <p v-else class="hist-empty">
          {{ verQ ? '没有匹配的版本' : '还没有历史版本' }}
        </p>
      </div>

      <mdui-button slot="action" variant="text" @click="historyOpen = false">关闭</mdui-button>
    </mdui-dialog>

    <!-- 轻提示 -->
    <transition name="toast">
      <div v-if="toastText" class="toast">{{ toastText }}</div>
    </transition>

    <!-- 截图查看器：自研，不依赖 mdui。滚轮缩放 / 拖拽平移 / 左右切换 / 关闭 -->
    <div
      v-if="viewer.open"
      class="viewer"
      @click.self="closeShot"
      @wheel.prevent="onWheel"
    >
      <button class="viewer-btn viewer-close" type="button" @click="closeShot" aria-label="关闭">✕</button>

      <button
        v-if="work.shots.length > 1"
        class="viewer-btn viewer-nav prev"
        type="button"
        @click.stop="prevShot"
        aria-label="上一张"
      >‹</button>

      <img
        class="viewer-img"
        :src="work.shots[viewer.index]"
        :style="viewerStyle"
        alt="截图"
        draggable="false"
        @mousedown.prevent="onDragStart"
      />

      <button
        v-if="work.shots.length > 1"
        class="viewer-btn viewer-nav next"
        type="button"
        @click.stop="nextShot"
        aria-label="下一张"
      >›</button>

      <span v-if="work.shots.length > 1" class="viewer-count">{{ viewer.index + 1 }} / {{ work.shots.length }}</span>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import FollowButton from '../components/FollowButton.vue'
import { api } from '../api'
import { useSession } from '../composables/useSession'
import { fromNow, dateLabel } from '../utils/time'
import { catLabel, catIcon } from '../utils/cats'

const route = useRoute()
const router = useRouter()
const { isLogin, user, openLogin } = useSession()

const wid = computed(() => String(route.params.wid || ''))

/* ===================== 数据 ===================== */
const work = ref(null)
const comments = ref([])
const author = ref(null)
const related = ref([])
const followed = ref(false)

const loading = ref(true)
const err = ref('')

/** 是不是我自己的作品 —— 是的话工具栏旁边多两个按钮 */
const isMine = computed(() => !!user.value && !!work.value && user.value.uid === work.value.uid)
/** 程序走应用商店那套排版 */
const isApp = computed(() => !!work.value && work.value.kind === 'app')
/** 市场脚本：只提供下载，不内嵌运行 */
const isJs = computed(() => !!work.value && work.value.kind === 'js')

/**
 * 审核状态提示条。只在自己看自己的作品、且还没过审时才有值 ——
 * 别人的作品要么是已通过，要么服务端直接 404 了。
 */
const audit = computed(() => {
  const st = work.value && work.value.status
  if (!isMine.value || !st || st === 'ok') return null
  if (st === 'pending') {
    return {
      kind: 'wait',
      icon: 'info',
      title: '审核中',
      text: '这件作品已经提交，管理员审核通过后才会出现在内容库和搜索结果里。'
    }
  }
  return {
    kind: 'no',
    icon: 'flag',
    title: '未通过审核',
    text: work.value.note
      ? `理由：${work.value.note}。改完再保存一次就会重新排队审核。`
      : '改完再保存一次就会重新排队审核。'
  }
})

async function load() {
  loading.value = true
  err.value = ''

  try {
    const w = await api.work(wid.value)
    work.value = w
    followed.value = false

    // 作者 / 评论 / 相关推荐互不依赖，一起发
    const [a, c, r] = await Promise.all([
      api.user(w.uid).catch(() => null),
      api.comments(wid.value).catch(() => ({ list: [] })),
      // 脚本的相关推荐也在市场里找，别把内容库的作品混进来
      (w.kind === 'js' ? api.mktWorks({ size: 12 }) : api.works({ cat: w.cat, size: 12 })).catch(() => ({
        list: []
      }))
    ])

    author.value = a
    followed.value = !!(a && a.followed)
    comments.value = c.list || []
    related.value = (r.list || []).filter((x) => x.wid !== w.wid).slice(0, 5)

    // 浏览数是个副作用，失败了不影响页面
    api
      .view(wid.value)
      .then((v) => {
        if (work.value) work.value.views = v.views
      })
      .catch(() => {})
  } catch (e) {
    err.value = e.code === 404 ? '这件作品不存在或已被删除' : e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

watch(wid, load, { immediate: true })

/* ===================== 试玩区 =====================
   有作品地址就把大图换成 iframe（投稿时填的就是这个地址）。 */
const stageEl = ref(null)
const frameKey = ref(0)
const isFull = ref(false)

const showFrame = computed(() => !isApp.value && !isJs.value && !!work.value && !!work.value.url)

/* iframe 的 sandbox：跨域作品放开 allow-same-origin（否则第三方页面读
   localStorage / cookie 会抛 SecurityError，很多 React 应用初始化就整页崩）；
   同源作品仍然不给，避免它摸到本站的存储。 */
const frameSandbox = computed(() => {
  const base =
    'allow-scripts allow-forms allow-popups allow-pointer-lock allow-orientation-lock allow-modals allow-downloads'
  return isCrossOrigin.value ? `${base} allow-same-origin allow-popups-to-escape-sandbox` : base
})

const isCrossOrigin = computed(() => {
  const u = (work.value && work.value.url) || ''
  if (!u) return false
  try {
    return new URL(u, location.href).origin !== location.origin
  } catch {
    return false
  }
})

/** 脚本下载地址：本地上传的补一个 ?name=，让浏览器存成 user.js / cue.js */
const scriptUrl = computed(() => {
  const w = work.value
  if (!w) return ''
  if (w.file) {
    const sep = w.file.includes('?') ? '&' : '?'
    return `${w.file}${sep}name=${encodeURIComponent(w.fname || 'user.js')}`
  }
  return w.url || ''
})

function sizeText(n) {
  if (!n) return '未知大小'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

function downloadScript() {
  if (!work.value) return
  const u = scriptUrl.value
  if (!u) return toast('作者还没有提供下载')
  window.open(u, '_blank', 'noopener')
}

const playLabel = computed(() => {
  if (!work.value) return '试玩'
  if (work.value.url) return '开始试玩'
  return work.value.image ? '查看大图' : '暂无作品地址'
})

/** 「官方页面」：优先作品地址，没有就落到作者主页 —— 保证这个按钮永远点得动 */
const officialUrl = computed(() => {
  if (!work.value) return '#'
  return work.value.url || (isJs.value ? scriptUrl.value : '') || `/profile?uid=${work.value.uid}`
})

function openWork() {
  if (!work.value) return
  // 市场脚本：没有可内嵌的页面，直接给下载
  if (isJs.value) return downloadScript()
  if (work.value.url) window.open(work.value.url, '_blank', 'noopener')
  else toast(isApp.value ? '作者还没有填下载地址' : '作者还没有填作品地址')
}

function play() {
  openWork()
}

function reload() {
  if (showFrame.value) {
    frameKey.value += 1
    toast('已重新加载作品')
    return
  }
  load()
  toast('已重新加载')
}

async function toggleFull() {
  const el = stageEl.value
  if (!el) return
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (el.requestFullscreen) await el.requestFullscreen()
    else toast('这个浏览器不支持全屏')
  } catch {
    toast('全屏被浏览器拦下了')
  }
}

function onFsChange() {
  isFull.value = !!document.fullscreenElement
}

onMounted(() => document.addEventListener('fullscreenchange', onFsChange))
onBeforeUnmount(() => document.removeEventListener('fullscreenchange', onFsChange))

/* 封面挂了退回渐变图，别留个破图标 */
const coverSrc = ref('')

watch(
  () => work.value && work.value.image,
  (img) => {
    coverSrc.value = img || gradient(wid.value)
  },
  { immediate: true }
)

/* 应用商店头图：优先用作品自己的图标 icon，没填才退回封面；
   两样都没有就留空，模板会显示默认的 app 图标（而不是把 16:9 渐变图塞进小方框） */
const iconSrc = ref('')

watch(
  () => work.value && (work.value.icon || work.value.image),
  (img) => {
    iconSrc.value = img || ''
  },
  { immediate: true }
)

/* hero 背景：拿作品封面铺底 + 一层深色蒙版，保证上面的白字看得清；
   没有封面时才退回原来的纯渐变。这就是「为什么老是渐变」的那个根因 */
const heroCover = computed(() => (work.value && work.value.image) || '')
const heroStyle = computed(() => {
  const u = heroCover.value
  if (!u) return {}
  return {
    backgroundImage: `linear-gradient(180deg, rgba(0, 0, 0, 0.34), rgba(0, 0, 0, 0.58)), url("${u}")`,
    backgroundSize: 'cover',
    backgroundPosition: 'center'
  }
})

function onCoverError(e) {
  const el = e.target
  if (el.dataset.fallback) return
  el.dataset.fallback = '1'
  el.src = gradient(wid.value)
}

function gradient(seed) {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  const hue = (h * 137.508) % 360
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="hsl(${hue},68%,64%)"/>` +
    `<stop offset="1" stop-color="hsl(${(hue + 52) % 360},68%,42%)"/>` +
    `</linearGradient></defs>` +
    `<rect width="1280" height="720" fill="url(#g)"/>` +
    `</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/* ===================== 作者自己的操作 ===================== */
function editWork() {
  // 市场脚本走它自己的简化表单
  router.push(isJs.value ? `/market/publish?wid=${wid.value}` : `/publish?wid=${wid.value}`)
}

const confirmOpen = ref(false)

function askDelete() {
  confirmOpen.value = true
}

async function doDelete() {
  confirmOpen.value = false
  try {
    await api.delWork(wid.value)
    router.replace('/library')
  } catch (e) {
    toast(e.message || '删除失败')
  }
}

/* ===================== 喜欢 / 收藏 ===================== */
const liked = computed(() => !!(work.value && work.value.liked))
const faved = computed(() => !!(work.value && work.value.faved))

async function toggleLike() {
  if (!work.value) return
  if (!isLogin.value) return openLogin()
  try {
    const r = await api.like(work.value.wid)
    work.value.liked = r.liked
    work.value.likes = r.likes
  } catch (e) {
    if (e.code === 401) openLogin()
    else toast(e.message || '操作失败')
  }
}

async function toggleFav() {
  if (!work.value) return
  if (!isLogin.value) return openLogin()
  try {
    const r = await api.fav(work.value.wid)
    work.value.faved = r.faved
    work.value.favs = r.favs
  } catch (e) {
    if (e.code === 401) openLogin()
    else toast(e.message || '操作失败')
  }
}

/* ===================== 评论区 ===================== */
const sort = ref('hot')
const sortEl = ref(null)

/* 和 mdui-tabs 一样，change 事件里最稳的是从组件宿主上读 value */
function syncSort() {
  const v = sortEl.value && sortEl.value.value
  if (typeof v === 'string' && v) sort.value = v
}

const shownComments = computed(() => {
  const list = comments.value.slice()
  if (sort.value === 'author' && work.value) {
    return list.filter((c) => c.uid === work.value.uid).sort((a, b) => b.at - a.at)
  }
  if (sort.value === 'new') return list.sort((a, b) => b.at - a.at)
  // 热评：先按赞数，赞数一样再按新
  return list.sort((a, b) => b.likes - a.likes || b.at - a.at)
})

const emptyText = computed(() =>
  sort.value === 'author' ? '作者还没有在评论区出现过。' : '还没有评论，来说两句吧。'
)

const draft = ref('')
const sending = ref(false)

async function send() {
  const text = draft.value.trim()
  if (!text || sending.value) return

  sending.value = true
  try {
    const r = await api.addComment(wid.value, text)
    draft.value = ''
    if (work.value) work.value.comments = r.comments

    const c = await api.comments(wid.value).catch(() => null)
    if (c) comments.value = c.list || []
    else toast('评论已发布')
  } catch (e) {
    if (e.code === 401) openLogin()
    else toast(e.message || '评论失败')
  } finally {
    sending.value = false
  }
}

async function likeComment(c) {
  if (!isLogin.value) return openLogin()
  try {
    const r = await api.likeComment(c.cid)
    c.liked = r.liked
    c.likes = r.likes
  } catch (e) {
    if (e.code === 401) openLogin()
    else toast(e.message || '操作失败')
  }
}

/* ===================== 更多 ===================== */
async function share() {
  const url = location.href
  try {
    await navigator.clipboard.writeText(url)
    toast('链接已复制')
  } catch {
    // 非安全上下文拿不到剪贴板，退化成提示
    toast(url)
  }
}

/* ===================== 版本历史 ===================== */
const historyOpen = ref(false)
const versions = ref([])
const verQ = ref('')

/** 按版本号过滤（大小写不敏感、子串匹配）。
 *  另外剔除「和当前版本完全相同」的那条 —— 首次发布会先落一条当前版本，
 *  还没更新过时它会和顶部的「当前版本」卡重复。 */
const filteredVersions = computed(() => {
  const cur = work.value || {}
  const q = verQ.value.trim().toLowerCase()
  return versions.value.filter((v) => {
    const sameAsCurrent =
      (v.version || '') === (cur.version || '') &&
      (v.url || '') === (cur.url || '') &&
      (v.note || '') === (cur.verlog || '')
    if (sameAsCurrent) return false
    if (q && !String(v.version || '').toLowerCase().includes(q)) return false
    return true
  })
})

async function openHistory() {
  if (!work.value) return
  verQ.value = ''
  historyOpen.value = true
  try {
    const r = await api.versions(work.value.wid)
    versions.value = r.list || []
  } catch (e) {
    versions.value = []
    toast(e.message || '历史记录加载失败')
  }
}

/* ===================== 举报 ===================== */
const REPORT_REASONS = ['含有违规内容', '违反平台政策', '垃圾广告或刷量', '侵犯权益', '其他']
const reportOpen = ref(false)
const reportReasonsEl = ref(null)
const reportReason = ref(REPORT_REASONS[0])
const reportDetail = ref('')
const reportBusy = ref(false)

function syncReportReason() {
  const v = reportReasonsEl.value && reportReasonsEl.value.value
  if (typeof v === 'string' && v) reportReason.value = v
}

/** 打开举报弹窗。preset 是「报告违反平台政策 / 含有违规内容」这种快捷入口带进来的理由 */
function report(preset) {
  reportReason.value = preset && REPORT_REASONS.includes(preset) ? preset : REPORT_REASONS[0]
  reportDetail.value = ''
  reportOpen.value = true
}

async function submitReport() {
  if (reportBusy.value || !work.value) return
  reportBusy.value = true
  try {
    await api.report(work.value.wid, reportReason.value, reportDetail.value.trim())
    reportOpen.value = false
    toast('举报已提交，我们会尽快核实处理')
  } catch (e) {
    toast(e.message || '举报失败', true)
  } finally {
    reportBusy.value = false
  }
}

/* ===================== 展示用 ===================== */
const authorChar = computed(() => charOf(work.value && work.value.sender))
const myChar = computed(() => charOf((user.value && (user.value.nick || user.value.name)) || ''))

function charOf(name) {
  return String(name || '?').trim().charAt(0).toUpperCase()
}

/* ===================== 轻提示 ===================== */
const toastText = ref('')
let toastTimer = 0

function toast(msg) {
  toastText.value = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastText.value = ''
  }, 2200)
}

/* ===================== 截图查看器 =====================
   自研的全屏查看器：滚轮缩放、拖拽平移、左右切换、Esc 关闭。
   不用 mdui 的 dialog，是因为它不支持滚轮缩放 + 自由拖拽这种交互。 */
const viewer = ref({ open: false, index: 0, scale: 1, tx: 0, ty: 0 })
let dragState = null

function openShot(i) {
  if (!work.value) return
  viewer.value = { open: true, index: i, scale: 1, tx: 0, ty: 0 }
  document.addEventListener('mousemove', onDragMove)
  document.addEventListener('mouseup', onDragEnd)
  document.addEventListener('keydown', onViewerKey)
}

function closeShot() {
  if (!viewer.value.open) return
  viewer.value.open = false
  document.removeEventListener('mousemove', onDragMove)
  document.removeEventListener('mouseup', onDragEnd)
  document.removeEventListener('keydown', onViewerKey)
}

function switchShot(step) {
  const n = work.value ? work.value.shots.length : 0
  if (n < 2) return
  viewer.value.index = (viewer.value.index + step + n) % n
  viewer.value.scale = 1
  viewer.value.tx = 0
  viewer.value.ty = 0
}

function nextShot() {
  switchShot(1)
}

function prevShot() {
  switchShot(-1)
}

function onWheel(e) {
  const delta = e.deltaY < 0 ? 0.18 : -0.18
  viewer.value.scale = Math.min(5, Math.max(0.5, viewer.value.scale + delta))
}

function onDragStart(e) {
  dragState = {
    x: e.clientX,
    y: e.clientY,
    tx: viewer.value.tx,
    ty: viewer.value.ty
  }
}

function onDragMove(e) {
  if (!dragState) return
  viewer.value.tx = dragState.tx + (e.clientX - dragState.x)
  viewer.value.ty = dragState.ty + (e.clientY - dragState.y)
}

function onDragEnd() {
  dragState = null
}

function onViewerKey(e) {
  if (e.key === 'Escape') closeShot()
  else if (e.key === 'ArrowRight') nextShot()
  else if (e.key === 'ArrowLeft') prevShot()
}

const viewerStyle = computed(() => ({
  transform: `translate(${viewer.value.tx}px, ${viewer.value.ty}px) scale(${viewer.value.scale})`
}))

onBeforeUnmount(() => {
  document.removeEventListener('mousemove', onDragMove)
  document.removeEventListener('mouseup', onDragEnd)
  document.removeEventListener('keydown', onViewerKey)
})

onBeforeUnmount(() => clearTimeout(toastTimer))
</script>

<style scoped>
.page {
  padding: 16px 22px 48px;
}

/* ---------- 面包屑 ---------- */
.crumbs {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 14px;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* 审核状态提示条（只有作者自己看得到） */
.audit {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 14px;
  padding: 11px 14px;
  border-radius: 12px;
  border: 1px solid;
}

.audit.wait {
  background: #fff8e1;
  border-color: #f2e0a8;
  color: #7a5c00;
}

.audit.no {
  background: #fdecec;
  border-color: #f2c4c4;
  color: #a02020;
}

.audit-ico {
  width: 18px;
  height: 18px;
  flex: none;
  margin-top: 1px;
}

.audit-txt b {
  font-size: 14px;
}

.audit-txt p {
  margin-top: 2px;
  font-size: 13px;
  opacity: 0.9;
}

.crumb {
  color: inherit;
  text-decoration: none;
  white-space: nowrap;
}

.crumb:hover {
  color: rgb(var(--mdui-color-primary));
}

.crumb.cur {
  color: rgb(var(--mdui-color-on-surface));
  overflow: hidden;
  text-overflow: ellipsis;
}

.crumb-sep {
  font-size: 13px;
  opacity: 0.45;
}

/* ---------- 加载 / 出错 ---------- */
.state {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 80px 0;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.state.is-err {
  flex-direction: column;
  gap: 8px;
}

.state.is-err b {
  font-size: 15px;
  color: rgb(var(--mdui-color-on-surface));
}

.state-ico {
  font-size: 30px;
}

.back {
  margin-top: 6px;
  font-size: 13px;
  color: rgb(var(--mdui-color-primary));
}

.spinner {
  width: 15px;
  height: 15px;
  border: 2px solid rgb(var(--mdui-color-outline-variant));
  border-top-color: rgb(var(--mdui-color-primary));
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* ---------- 两栏 ---------- */
.cols {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 296px;
  gap: 20px;
  align-items: start;
}

/* 窄屏收成单栏，右栏掉到下面 */
@media (max-width: 1040px) {
  .cols {
    grid-template-columns: minmax(0, 1fr);
  }
}

.main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* ---------- 网页作品：试玩区 ---------- */
.stage {
  position: relative;
  aspect-ratio: 16 / 9;
  border-radius: 14px;
  overflow: hidden;
  background: rgb(var(--mdui-color-surface-container));
  border: 1px solid rgb(var(--mdui-color-outline-variant));
}

.stage img,
.stage .frame {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.stage img {
  object-fit: cover;
}

.frame {
  border: none;
  background: #fff;
}

/* 全屏时用 contain，别把画面裁掉 */
.stage:fullscreen {
  aspect-ratio: auto;
  border-radius: 0;
  border: none;
  background: #000;
}

.stage:fullscreen img {
  object-fit: contain;
}

.play {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: inline-flex;
  align-items: center;
  gap: 9px;
  height: 46px;
  padding: 0 22px;
  border: none;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 14px;
  font-family: inherit;
  cursor: pointer;
  backdrop-filter: blur(6px);
  transition:
    background 0.15s,
    transform 0.15s;
}

.play:hover {
  background: rgba(0, 0, 0, 0.72);
  transform: translate(-50%, -50%) scale(1.04);
}

.play-ico {
  font-size: 18px;
}

/* ---------- 市场脚本：下载卡 ---------- */
.script {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.script-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px 20px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 14px;
  background: rgb(var(--mdui-color-surface));
}

.script-ico {
  width: 46px;
  height: 46px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 12px;
  background: rgb(var(--mdui-color-primary-container));
  color: rgb(var(--mdui-color-on-primary-container));
  font-size: 24px;
}

.script-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.script-name {
  font-size: 15px;
  color: rgb(var(--mdui-color-on-surface));
  word-break: break-all;
}

.script-size {
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.script-dl {
  flex: none;
  --shape-corner: 9px;
}

.script-tip {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* ---------- 工具栏 ---------- */
.tools {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.tool {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: rgb(var(--mdui-color-on-surface-variant));
  font-size: 13px;
  font-family: inherit;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}

.tool:hover {
  background: rgb(var(--mdui-color-surface-container));
  color: rgb(var(--mdui-color-on-surface));
}

/* ---------- 作者自己的操作条 ---------- */
.owner {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 14px;
  border: 1px dashed rgb(var(--mdui-color-primary));
  border-radius: 12px;
  background: rgb(var(--mdui-color-primary-container));
}

.owner-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: rgb(var(--mdui-color-on-primary-container));
}

.owner-acts {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
}

.own-btn {
  --shape-corner: 9px;
}

.own-btn.danger {
  color: rgb(var(--mdui-color-error));
}

/* ---------- 应用商店式排版 ---------- */
.store {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.store-hero {
  display: flex;
  align-items: flex-start;
  gap: 18px;
  padding: 20px;
  border-radius: 16px;
  background:
    linear-gradient(135deg, rgb(var(--mdui-color-primary-container)), rgb(var(--mdui-color-tertiary-container)));
  background-size: cover;
  background-position: center;
  color: rgb(var(--mdui-color-on-surface));
}

/* 有封面图时，hero 铺的是照片 + 深色蒙版，文字一律走白色 */
.store-hero.has-cover {
  color: #fff;
}

.store-hero.has-cover .store-sub,
.store-hero.has-cover .store-metrics,
.store-hero.has-cover .store-desc {
  color: rgba(255, 255, 255, 0.88);
}

.store-hero.has-cover .ver-chip {
  background: rgba(255, 255, 255, 0.22);
  color: #fff;
}

.store-icon {
  width: 108px;
  height: 108px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 22px;
  overflow: hidden;
  background: rgb(var(--mdui-color-surface));
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.16);
  font-size: 40px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.store-icon img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.store-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.store-title {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.3;
}

.store-sub,
.store-metrics {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.metric {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.store-desc {
  margin: 2px 0 0;
  font-size: 13px;
  line-height: 1.65;
  color: rgb(var(--mdui-color-on-surface-variant));
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.store-cta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 4px;
}

.cta {
  --shape-corner: 8px;
}

.store-block {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px 20px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 14px;
  background: rgb(var(--mdui-color-surface));
}

.store-h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface));
}

.store-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.75;
  white-space: pre-wrap;
  word-break: break-word;
  color: rgb(var(--mdui-color-on-surface));
}

.store-text.is-empty {
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* 屏幕截图横排 */
.shots {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 12px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.shot {
  display: block;
  padding: 0;
  border: none;
  font: inherit;
  cursor: pointer;
  aspect-ratio: 16 / 10;
  border-radius: 10px;
  overflow: hidden;
  background: rgb(var(--mdui-color-surface-container));
}

.shot img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.2s;
}

.shot:hover img {
  transform: scale(1.04);
}

/* 底部信息块：四列，窄屏自动掉行 */
.facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 18px;
}

.fact {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}

.fact-k {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.fact-link {
  font-size: 13px;
  color: rgb(var(--mdui-color-primary));
  text-decoration: none;
  word-break: break-all;
}

.fact-link.is-mute {
  color: rgb(var(--mdui-color-on-surface-variant));
}

.fact-btn {
  padding: 0;
  border: none;
  background: none;
  color: rgb(var(--mdui-color-primary));
  font-family: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}

.fact-btn:hover {
  text-decoration: underline;
}

/* ---------- 作者行 ---------- */
.author-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.who {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  color: inherit;
}

.ava {
  width: 40px;
  height: 40px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  background: rgb(var(--mdui-color-primary));
  color: rgb(var(--mdui-color-on-primary));
  font-size: 16px;
  font-weight: 600;
  line-height: 1;
  user-select: none;
}

.ava.sm {
  width: 34px;
  height: 34px;
  font-size: 14px;
}

.ava.lg {
  width: 46px;
  height: 46px;
  font-size: 18px;
}

.ava img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.who-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.who-name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  color: rgb(var(--mdui-color-on-surface));
}

.who-badge {
  height: 19px;
  padding: 0 7px;
  display: inline-grid;
  place-items: center;
  border-radius: 5px;
  background: rgb(var(--mdui-color-tertiary-container));
  color: rgb(var(--mdui-color-on-tertiary-container));
  font-size: 11px;
  font-weight: 600;
}

.who-sub {
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* ---------- 标题 / 简介 ---------- */
.block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.title {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  line-height: 1.35;
  color: rgb(var(--mdui-color-on-surface));
}

.edited {
  margin-left: 8px;
  font-size: 12px;
  font-weight: 400;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.about {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
  color: rgb(var(--mdui-color-on-surface));
}

.about.is-empty {
  color: rgb(var(--mdui-color-on-surface-variant));
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  background: rgb(var(--mdui-color-surface-container));
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.tag-mark {
  width: 14px;
  height: 14px;
  flex: none;
  border-radius: 3px;
}

/* ---------- 操作行 ---------- */
.acts {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 0;
  border-top: 1px solid rgb(var(--mdui-color-outline-variant));
  border-bottom: 1px solid rgb(var(--mdui-color-outline-variant));
}

.act {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 15px;
  border: none;
  border-radius: 999px;
  background: rgb(var(--mdui-color-surface-container));
  color: rgb(var(--mdui-color-on-surface-variant));
  font-size: 13px;
  font-family: inherit;
  text-decoration: none;
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}

.act:hover {
  background: rgb(var(--mdui-color-surface-container-high));
  color: rgb(var(--mdui-color-on-surface));
}

.act.on {
  background: rgb(var(--mdui-color-primary-container));
  color: rgb(var(--mdui-color-on-primary-container));
}

.act.is-icon {
  width: 38px;
  padding: 0;
  justify-content: center;
}

.act-n {
  font-weight: 600;
}

.act-more {
  margin-left: auto;
}

.more-menu {
  --shape-corner: 12px;
}

.mi {
  font-size: 19px;
}

/* ---------- 评论区 ---------- */
.cmt-block {
  padding-top: 6px;
}

.cmt-head {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.cmt-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface));
}

.cmt-n {
  margin-left: 4px;
  font-size: 13px;
  font-weight: 400;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.cmt-sort {
  margin-left: auto;
}

.cmt-form {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 14px;
  background: rgb(var(--mdui-color-surface));
}

.cmt-input {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ta {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: rgb(var(--mdui-color-surface-container));
  color: rgb(var(--mdui-color-on-surface));
  font-family: inherit;
  font-size: 13px;
  line-height: 1.6;
  resize: vertical;
  outline: none;
  transition: border-color 0.15s;
}

.ta:focus {
  border-color: rgb(var(--mdui-color-primary));
}

.ta::placeholder {
  color: rgb(var(--mdui-color-on-surface-variant));
}

.cmt-foot {
  display: flex;
  align-items: center;
  gap: 10px;
}

.hint {
  margin-right: auto;
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.send {
  --shape-corner: 999px;
}

.cmt-guest {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 1px dashed rgb(var(--mdui-color-outline-variant));
  border-radius: 14px;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.cmt-guest .send {
  margin-left: auto;
}

.cmt-empty {
  margin: 6px 0 0;
  padding: 28px 0;
  text-align: center;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.cmt-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
}

.cmt {
  display: flex;
  gap: 10px;
  padding: 14px 0;
  border-bottom: 1px solid rgb(var(--mdui-color-outline-variant));
}

.cmt:last-child {
  border-bottom: none;
}

.cmt-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.cmt-top {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.cmt-name {
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface));
}

.tag-author {
  height: 18px;
  padding: 0 6px;
  display: inline-grid;
  place-items: center;
  border-radius: 5px;
  background: rgb(var(--mdui-color-primary-container));
  color: rgb(var(--mdui-color-on-primary-container));
  font-size: 11px;
  font-weight: 600;
}

.cmt-time {
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.cmt-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
  color: rgb(var(--mdui-color-on-surface));
}

.cmt-like {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: rgb(var(--mdui-color-on-surface-variant));
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  transition:
    background 0.15s,
    color 0.15s;
}

.cmt-like:hover {
  background: rgb(var(--mdui-color-surface-container));
}

.cmt-like.on {
  color: rgb(var(--mdui-color-primary));
}

.cmt-like.on :deep(.ic) {
  fill: currentColor;
}

/* ---------- 侧栏 ---------- */
.side {
  display: flex;
  flex-direction: column;
  gap: 14px;
  position: sticky;
  top: 16px;
}

@media (max-width: 1040px) {
  .side {
    position: static;
  }
}

.card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 14px;
  background: rgb(var(--mdui-color-surface));
}

.card-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.au {
  display: flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  color: inherit;
  min-width: 0;
}

.au-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.au-name {
  font-size: 15px;
  color: rgb(var(--mdui-color-on-surface));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.au-sign {
  font-size: 12px;
  line-height: 1.5;
  color: rgb(var(--mdui-color-on-surface-variant));
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.au-follow {
  align-self: flex-start;
}

.au-stats {
  display: flex;
  gap: 18px;
  padding-top: 4px;
  border-top: 1px solid rgb(var(--mdui-color-outline-variant));
}

.au-stat {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.au-stat b {
  font-size: 14px;
  color: rgb(var(--mdui-color-on-surface));
}

.data {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.data-row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}

.data-k {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.data-v {
  margin-left: auto;
  color: rgb(var(--mdui-color-on-surface));
}

.rel {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rel-item {
  display: flex;
  gap: 9px;
  text-decoration: none;
  color: inherit;
  min-width: 0;
}

.rel-cover {
  width: 74px;
  height: 46px;
  flex: none;
  border-radius: 8px;
  overflow: hidden;
  background: rgb(var(--mdui-color-surface-container));
}

.rel-cover img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.rel-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
}

.rel-title {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.35;
  color: rgb(var(--mdui-color-on-surface));
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.rel-item:hover .rel-title {
  color: rgb(var(--mdui-color-primary));
}

.rel-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.rel-meta :deep(.ic) {
  font-size: 13px;
}

.dot {
  opacity: 0.5;
}

/* ---------- 确认框 / 轻提示 ---------- */
.confirm {
  --shape-corner: 20px;
}

.danger-btn {
  --shape-corner: 9px;
  --mdui-color-primary: var(--mdui-color-error);
  --mdui-color-on-primary: var(--mdui-color-on-error);
}

.toast {
  position: fixed;
  left: 50%;
  bottom: 36px;
  transform: translateX(-50%);
  z-index: 90;
  max-width: 76vw;
  padding: 10px 18px;
  border-radius: 999px;
  background: rgb(var(--mdui-color-inverse-surface));
  color: rgb(var(--mdui-color-inverse-on-surface));
  font-size: 13px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.22);
  word-break: break-all;
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.2s,
    transform 0.2s;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 10px);
}
/* ---------- 截图查看器 ---------- */
.viewer {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.86);
  cursor: zoom-out;
  user-select: none;
  -webkit-user-select: none;
}

.viewer-img {
  max-width: 92vw;
  max-height: 92vh;
  object-fit: contain;
  border-radius: 8px;
  box-shadow: 0 12px 48px rgba(0, 0, 0, 0.55);
  cursor: grab;
  transition: transform 0.04s linear;
  will-change: transform;
}

.viewer-img:active {
  cursor: grabbing;
}

.viewer-btn {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-family: inherit;
  cursor: pointer;
  backdrop-filter: blur(4px);
  transition: background 0.15s;
}

.viewer-btn:hover {
  background: rgba(255, 255, 255, 0.28);
}

.viewer-close {
  top: 18px;
  right: 18px;
  width: 42px;
  height: 42px;
  font-size: 18px;
}

.viewer-nav {
  top: 50%;
  transform: translateY(-50%);
  width: 48px;
  height: 48px;
  font-size: 30px;
  line-height: 1;
}

.viewer-nav.prev {
  left: 18px;
}

.viewer-nav.next {
  right: 18px;
}

.viewer-count {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  padding: 5px 14px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.5);
  color: #fff;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

/* ---------- 版本号 chip ---------- */
.ver-chip {
  padding: 1px 8px;
  border-radius: 999px;
  background: rgb(var(--mdui-color-secondary-container));
  color: rgb(var(--mdui-color-on-secondary-container));
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* ---------- 版本历史弹窗 ---------- */
.hist-dlg {
  --shape-corner: 20px;
}

.hist-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(560px, 82vw);
  max-height: 62vh;
  overflow-y: auto;
  padding: 4px 2px;
}

.hist-search {
  width: 100%;
}

.hist-search::part(container) {
  height: 40px;
  border-radius: 10px;
}

.hist-cur,
.hist-item {
  padding: 12px 14px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 12px;
  background: rgb(var(--mdui-color-surface));
}

.hist-cur {
  border-color: rgb(var(--mdui-color-primary));
  background: rgb(var(--mdui-color-surface-container));
}

.hist-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.hist-ver {
  font-size: 14px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface));
  font-variant-numeric: tabular-nums;
}

.hist-badge {
  padding: 1px 8px;
  border-radius: 999px;
  background: rgb(var(--mdui-color-primary));
  color: rgb(var(--mdui-color-on-primary));
  font-size: 11px;
  font-weight: 600;
}

.hist-date {
  margin-left: auto;
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
  font-variant-numeric: tabular-nums;
}

.hist-note {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: rgb(var(--mdui-color-on-surface-variant));
  white-space: pre-wrap;
  word-break: break-word;
}

.hist-acts {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 10px;
}

.hist-dl {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border-radius: 8px;
  background: rgb(var(--mdui-color-primary));
  color: rgb(var(--mdui-color-on-primary));
  font-size: 13px;
  text-decoration: none;
}

.hist-mute {
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.hist-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.hist-empty {
  margin: 10px 0;
  text-align: center;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}
</style>
