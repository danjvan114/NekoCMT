# src/UI —— 本站自建 UI 组件库

普通 Vue SFC，无第三方运行时，无兼容层。

## 命名规则

`mi-` 前缀 + 短名，文件 / 导出 / 标签三者对齐：

| 文件 | 导出 | 模板 |
| --- | --- | --- |
| `mi-btn.vue` | `MiBtn` | `<mi-btn>` |
| `mi-input.vue` | `MiInput` | `<mi-input>` |
| `mi-dialog.vue` | `MiDialog` | `<mi-dialog>` |
| `mi-select.vue` | `MiSelect` | `<mi-select>` |
| `mi-progress.vue` | `MiProgress` | `<mi-progress>` |
| `mi-menu.vue` | `MiMenu` | `<mi-menu>` |
| `mi-tooltip.vue` | `MiTooltip` | `<mi-tooltip>` |
| `mi-tabs.vue` | `MiTabs` | `<mi-tabs>` |
| `mi-segmented.vue` | `MiSegmented` | `<mi-segmented>` |

已全局注册，页面里不用 import。业务组件（NkCard、TopBar 这类）留在 `src/components/`，不加前缀。

## 组件

### 1. mi-btn 按钮

`variant` 决定填充：`solid` 实心 / `ghost` 鬼 / `outline` 描边 / `text` 文字
`shape` 决定形状：`square` 方 / `rounded` 圆角 / `circle` 圆形
只给图标不给文字时自动圆形。

| 想要的 | 写法 |
| --- | --- |
| 普通按钮（方） | `<mi-btn>保存</mi-btn>` |
| 鬼按钮 | `<mi-btn variant="ghost">取消</mi-btn>` |
| 圆形按钮（图标） | `<mi-btn><template #icon><Icon name="plus"/></template></mi-btn>` |
| 圆角按钮 | `<mi-btn shape="rounded">确定</mi-btn>` |
| 图标圆角按钮 | `<mi-btn shape="rounded"><template #icon>…</template>新建</mi-btn>` |
| 图标普通按钮 | `<mi-btn><template #icon>…</template>新建</mi-btn>` |
| 带指示器按钮 | `<mi-btn :indicator="3">消息</mi-btn>` / `:indicator="true"` 出圆点 |

其他：`size` = `sm|md|lg`、`block`、`disabled`、`loading`、`type`。只派发 `click`。

### 2. mi-input 输入

| 想要的 | 写法 |
| --- | --- |
| 普通输入框 | `<mi-input v-model="x" />` |
| 鬼输入框 | `<mi-input v-model="x" variant="ghost" />` |
| 线条输入框 | `<mi-input v-model="x" variant="line" />` |

插槽 `#prefix` / `#suffix`，事件 `enter` / `esc` / `clear`，属性 `clearable` `type` `maxlength` `readonly` `disabled` `size`。

### 3. mi-dialog 询问

| 想要的 | `type` | 按钮 |
| --- | --- | --- |
| 是否 | `confirm` | 取消 / 是 |
| 是否消 | `confirm-cancel` | 取消 / 否 / 是 |
| 是 | `alert` | 知道了 |
| 输入 | `prompt` | 取消 / 确定，带输入框 |

```vue
<mi-dialog v-model="open" type="confirm" title="删除这条作品？" message="删了就找不回来。"
           @ok="remove" />

<mi-dialog v-model="open" type="prompt" title="重命名" placeholder="新标题"
           :default-value="old" @ok="(v) => rename(v)" />
```

事件 `ok(value)` / `no` / `cancel`；点遮罩和 Esc 都走 `cancel`。

### 4. mi-select 选择器

| 想要的 | `mode` |
| --- | --- |
| 普通下拉菜单 | `dropdown`（默认） |
| 询问式窗体选择器 | `sheet`（底部弹出） |

```vue
<mi-select v-model="sort" :options="[{ label: '最新', value: 'new' }]" />
<mi-select v-model="cat" mode="sheet" title="选择分类" :options="cats" />
```

`options` 形如 `{ label, value, disabled? }`，事件 `change(option)`。

### 5. mi-progress 进度

| 想要的 | 写法 |
| --- | --- |
| 普通条 | `<mi-progress :value="42" />` |
| 圆形 | `<mi-progress :value="42" type="circle" />` |
| 无限进度 | `<mi-progress indeterminate />` / `type="circle" indeterminate` |

`size` 是圆形直径（px），`stroke` 是线宽（相对 100 的 viewBox）。

### 6. mi-segmented 分段选择

```vue
<mi-segmented v-model="sort" :items="[
  { key: 'hot', label: '热评' },
  { key: 'new', label: '最新' },
  { key: 'author', label: '只看作者' }
]" />
```

`items` 形如 `{ key, label, disabled? }`，`v-model` 绑 key，事件 `change(key)`。

## 颜色

强调色只有一个源头：

```css
:root { --mi-accent: #bdfb0e; --mi-on-accent: #1a1c00; }
```

其余角色色由 `color-mix` 从它派生。主题类 `mi-theme-light` / `mi-theme-dark` / `mi-theme-auto` 挂在 `<html>`，`index.html` 里有同步脚本提前套上，避免深色刷新闪白。

## 新增组件

1. 写 `UI/mi-xxx.vue`，样式只用 `--mi-*` 令牌
2. `UI/index.js` 的 `COMPONENTS` 加一行
