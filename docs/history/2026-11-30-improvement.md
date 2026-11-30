# go-mdview 代码评审与优化建议（合并终稿）

> 本文件由两轮评审文档（原「代码评审与优化建议」与「开放问题答复」）合并而成，是唯一保留版本。
> 状态标注以 2026-11-30 实仓为准：两轮评审提出的问题中，部分已在本轮开发中落地修复。
> 原始文档中的「脱敏待核验」项（svg-export.ts、mindmap-model.ts、HOSTILE_CASES 导出等）已在实仓确认存在且可用，不再列为疑点。

---

## 一、第一轮 14 项确定问题：状态对照

| # | 问题 | 状态 |
|---|---|---|
| 1 | `api.ts` 静态 import bindings，Mock 模式依赖生成物 | ⚠ **有意保留静态**：曾改为动态 import，生产环境下 chunk 加载失败导致所有绑定调用挂起（界面卡死、✕ 失效），已回退。**结论：bindings 必须静态 import，勿再改回**。浏览器 Mock 由 `getApi()` 的 `isDesktop()` 分支解决 |
| 2 | `as unknown as Settings` 双重断言 | ✅ `parseSettings(raw: unknown)` 逐字段校验 |
| 3 | mindmap 模块级可变状态串扰 | ✅ 状态收进 `createMindMap` 闭包 |
| 4 | mindmap SVG 绕过统一净化出口 | 🟡 渲染主链路已走 `sanitizePeleSvg()`；导出链路（`svgToString` 规格化、`var()` fallback 解析）待补回归用例（见 N2） |
| 5 | `destroy()` 漏清监听与 DOM | ✅ wheel/pointerdown/window 监听 + RO + `viewport.remove()` 齐全 |
| 6 | README 与实现矛盾 | 🟡 大部分同步；`window._wails` 注入实证仍缺 |
| 7 | `maybeMath(全文)` 被代码块 `$` 误触发 | ✅ 改为 `mathInTokens(tokens)` 遍历 token |
| 8 | 未 catch 的 floating promises | ✅ `store.ts` 已加 `safe()` 兜底（PushHistory/SaveSettings/SetWindowTitle/WindowPin/CopyText/WindowClose 等 8 处） |
| 9 | `exportHtml()` 导出陈旧/「渲染中」内容 | 🟡 已加导图独占视图报错 + try/catch；图形渲染完成等待、hljs/KaTeX 主题 CSS 内联仍未做 |
| 10 | `postprocessAlerts()` 在净化后拼字符串 | ✅ 已移入 blockquote renderer，在 `sanitizeHtml()` 之前完成，函数已删除 |
| 11 | `![[file]]` 用 `encodeURI` 破坏图片语法 | ✅ 改用 `<...>` 包裹 + 转义 |
| 12 | `remoteAllowed()` 正则回溯 | ✅ 改为非回溯 `wildcardMatch`，限制 64 条/2048 字符/16 个 `*` |
| 13 | 导出图片 `io.ReadAll` 无上限 | ✅ `export.go` 单图 10MB/总额 50MB 上限 |
| 14 | 两份 hljs 主题 CSS 静态 `?raw` 双 style 节点 | ✅ 合并为单 style 节点：dark 规则作用域到 `[data-theme='dark']`，切主题由 html 属性纯 CSS 驱动，不重注入 |

**统计：✅ 10 / 🟡 3 / ⚠ 1（有意保留）。**

## 二、第二轮「渲染与复制不一致」R1–R7 与新发现

### 2.1 R1–R7 状态

| 根因 | 状态 | 说明 |
|---|---|---|
| R1 背景缺失 + CF_DIB 丢 alpha | ❌ | 无 `fillRect`/背景 `<rect>`；`clipboard_windows.go` 只写 32bpp `BI_RGB` |
| R2 独立 SVG 无固有尺寸 | 🟡 | `exportSvg()` 走 DOM 序列化；`width/height/viewBox/xmlns` 规格化与背景铺底待核验 |
| R3 字体环境不同 | ❌ | 无 `document.fonts.ready`、无字体内嵌 |
| R4 两套配色源 | ✅（前提成立） | `THEME_VARS`/`inlineThemeVars` 已删，变量收敛到 `.mm-container` 单一源；变量清单已补齐（N1） |
| R5 异步竞态 `exportSvg()` 同步返回 | ❌ | 无 `ready()`/`renderPromise`；`showError()` 时仍 fallback 到 `lastSvg` |
| R6 视图 transform 与全图语义 | ❌ | 无 `currentView` 选项 |
| R7 跨平台剪贴板 | ❌ | 非 Windows 未降级；`CopyImage` error 前端是否 catch 待确认 |

### 2.2 N1–N5 状态

| # | 问题 | 状态 |
|---|---|---|
| N1 | CSS 变量清单不全，mindmap 分支色丢失 | ✅ `.mm-container` 已补齐 light/dark 两套完整 `--pele-*`（含 series-1..8、fg-on-light/dark、error、字重、radius）；mono/pastel/gray 预设经 `data-mm-theme` 接线（切换零重渲染）；`PELE_CSS_VARS` 与 style.css 声明的一致性已加 `core.test.ts` 断言 |
| N2 | `svgToString()` 测试覆盖不足 | 🟡 已有内联与空声明用例；待补：继承变量的 getComputedStyle 读取、xmlns/width/height/viewBox/背景 rect 断言、`var(, fallback)` 解析、未完成渲染返回空串、属性注入 |
| N3 | `exportSvg()` 与 `getSvgElement()` 双出口 | ❌ 建议收敛为单一契约 `snapshot(opts?)`：内部 `standaloneSvg = 规格化(sanitizePeleSvg(svg))`，屏幕、导出、复制、PNG 全部由它派生 |
| N4 | `setDark()` 全量重渲染 + 竞态 | ❌ Pele 配色已由 CSS 变量驱动，`setDark()` 应只刷新导出缓存或实时读 DOM；`render()` 建议改「排队 + 只跑最后一次」 |
| N5 | `naturalW/H` 为 0 无兜底 | ❌ 建议从 SVG `viewBox` 或 `getBBox()` 兜底，并加回归用例 |

## 三、优化建议落地状态

| 建议 | 状态 |
|---|---|
| Mindmap 第三方化（Pele + `mindmap-model.ts`），删 808 行自研布局 | ✅ |
| `sanitize-check` 前移到 vite build 之前 | ✅ |
| **i18n 四语按语言拆分** | ✅ 词典拆到 `src/locales/{zh-CN,en,ja,de}.ts`；zh-CN 静态打包作回落与 `I18nKey` 基准，en/ja/de 在 `setLang` 首次切换时动态 import，载入后 bump `dictRev` 触发 `t()` 重渲染；`i18n-skeleton.mjs` 改解析 locales 文件 |
| **postprocessAlerts 移入 renderer** | ✅（见第一轮 #10） |
| **api.ts 绑定动态化** | ✅→回退，最终结论为静态 import（见第一轮 #1） |
| **store.ts floating promise 兜底** | ✅（见第一轮 #8） |
| **hljs 双主题合并** | ✅（见第一轮 #14） |
| **N1 CSS 变量补齐 + 一致性断言** | ✅ |
| `vite.config.ts` 补 Wails 插件 / manualChunks / terser / visualizer | ❌ 仍 7 行 `plugins:[vue()]` |
| 移除 `mermaid@11.12.0` 双引擎依赖 | ❌ 未动 |
| CodeMirror 动态化 / 按需引入 | ❌ |
| `exportHtml()` 完整性（图形渲染完成 + 主题 CSS 内联） | 🟡 |
| 非 Windows 剪贴板降级 / CF_DIBV5 | ❌ |
| `demo.ts` 纯路径函数拆分 / 大文档 Worker 化 / `treeCache` LRU | ❌ |

## 四、Pele 能力边界（选型结论，保留备查）

- **支持**：配色主题（唯一机制是 `--pele-*` CSS 变量，改变量即变色、零重渲染）；mindmap 语法层节点形状/`:::class`/`::icon()`；render options 的 `padding/fontSize/fontFamily/maxWidth/responsive` 等；`options.config`（支持程度因图型而异，需实测）。
- **不支持**：4 布局/4 连线切换 API；Mermaid `theme`/`themeVariables`；mindmap 里的 `classDef`/`style`/`click`/`direction`。`pele.supports()` 只判图类型，不证明 config 生效。
- **关键事实**：mindmap 分支色取 `--pele-series-1..8`（缺声明即丢色）；换 `--pele-font` 必须重新 `render()`（文字度量变化）。
- Mermaid 12.2+ 的 `colorBy: depth`、frontmatter `layout: tidy-tree` 是否生效，须以锁定的 `pele@1.13.0` 实测为准。

## 五、剩余待办（按优先级）

1. **P0 体验收口（约 1 天）**：N3/N4/N5 收敛单一渲染源（背景铺底、`fonts.ready`、`ready()` 串行化），一次收口 R1/R2/R3/R5/R6；R1 剪贴板补背景合成防 alpha 黑底。
2. **P1 工程收口（约 1 天）**：`vite.config.ts` 补分包/压缩/visualizer；`exportHtml()` 等图形渲染完成再取 innerHTML、主题 CSS 内联；非 Windows 剪贴板降级；`App.CopyImage` error 必须 `await ... .catch(toast)`。
3. **P2 体积专项（按需）**：评估移除 mermaid 依赖；CodeMirror 动态化/按需；N2 补齐导出串回归用例并入 CI。
4. **核对项**：`window._wails` 注入实证；CSP 实际值复核（补 `object-src 'none'`、`base-uri 'none'`）。

## 六、本次实施的经验教训

1. **bindings 禁止动态 import**：生产环境动态 chunk 加载失败时 `getApi()` 的 Promise 永不落地，所有绑定调用静默挂起（无报错、按钮无响应），排查困难。静态 import 是最终结论。
2. **`--pele-*` 变量清单与 `PELE_CSS_VARS` 必须同步**：已有 `core.test.ts` 一致性断言兜底，新增变量时两处一起改。
3. **统一净化出口原则**：一切不可信 HTML/SVG 拼接必须在 `sanitizeHtml`/`sanitizeSvg`/`sanitizePeleSvg` 之前完成（renderer 内），之后只允许经净化出口回灌。
