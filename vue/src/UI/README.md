# src/UI —— 本站自建 UI 组件库

全部是普通 Vue SFC，没有第三方运行时、没有兼容层。

## 命名规则

统一 `mi-` 前缀 + 短名，文件名、导出名、标签名三者对齐：

| 文件 | 导出 | 模板里写 |
| --- | --- | --- |
| `mi-btn.vue` | `MiBtn` | `<mi-btn>` |
| `mi-input.vue` | `MiInput` | `<mi-input>` |
| `mi-switch.vue` | `MiSwitch` | `<mi-switch>` |

- 基础控件一律加 `mi-`，不带站点语义
- 业务组件（`NkCard`、`TopBar` 这种耦合页面含义的）放 `src/components/`，不加前缀
- 事件用原生名（`click` / `change` / `input`）
- 样式只用 `--mi-*` 令牌，不写死颜色和尺寸

## 目录

```
UI/
├─ index.js          # 入口：注册表 + install(app)
├─ theme.js          # setTheme / setColorScheme
├─ mi-btn.vue        # 按钮
└─ styles/
   └─ tokens.css     # 颜色 / 圆角 / 间距 / 字号 / 控件尺寸
```

## mi-btn

```vue
<mi-btn>保存</mi-btn>
<mi-btn variant="tonal">取消</mi-btn>
<mi-btn variant="outlined" size="sm">编辑</mi-btn>
<mi-btn variant="text" :loading="saving" @click="save">提交</mi-btn>
<mi-btn block size="lg"><template #icon><Icon name="plus" /></template>新建</mi-btn>
```

| prop | 取值 | 默认 |
| --- | --- | --- |
| `variant` | `filled` `tonal` `outlined` `text` | `filled` |
| `size` | `sm` `md` `lg`（32 / 40 / 48 高） | `md` |
| `type` | 原生 button type | `button` |
| `disabled` / `loading` / `block` | Boolean | `false` |

只派发 `click`；`loading`、`disabled` 时不派发。

## 颜色

强调色只有一个源头，改一行换整站主色：

```css
:root { --mi-accent: #bdfb0e; --mi-on-accent: #1a1c00; }
```

其余角色色（`--mi-color-primary-container` 之类）用 `color-mix` 从 `--mi-accent` 派生，不用 JS 算。
主题类名 `mi-theme-light` / `mi-theme-dark` / `mi-theme-auto` 挂在 `<html>` 上，`index.html` 里有一段同步脚本提前套类，避免深色模式刷新闪白。

## 新增组件要动的两处

1. 写 `UI/mi-xxx.vue`，`defineProps` + `defineEmits`，样式只用令牌
2. `UI/index.js` 的 `COMPONENTS` 加一行，模板即可直接用（已全局注册）
