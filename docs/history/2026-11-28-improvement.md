# go-mdview 代码精简与 MindMap 风格扩展分析
## 一、精简代码:可行方向分析
这个项目的代码组织整体已经比较克制(sanitize 单一来源、vendor 动态加载、api 显式映射),但仍有一些精简空间,按收益排序:
### 1.1 依赖体积(收益最大)
| 依赖 | 现状 | 建议 | 预估收益 |
|---|---|---|---|
| highlight.js 11.9.0 | 全量引入 | 改为 `highlight.js/lib/common`(30+ 常用语言子集) | 减 60–80% |
| marked 15.0.12 + 16.4.2 | 双版本并存(mermaid 传递依赖) | 按文档提示重查 `renderer.table` 复刻代码后统一升到 16 | 省一份解析器 |
| mermaid 11.12.0(~2.7MB) | 最大头,已动态 import | 确认 manualChunks 独立成 chunk、首屏不加载;用户默认 Pele 时 Mermaid.js 完全懒加载 | 首屏减负 |
| mock.ts / demo.ts | 生产包仍含 mock chunk | 用 `if (import.meta.env.DEV)` 包裹动态 import,Vite 会 tree-shake 掉 | 桌面包减几十 KB |
其中 **mock.ts 的问题最隐蔽**:`api.ts` 中 `(await import('./mock')).mockApi` 的动态 import 在桌面生产构建里依然会进 bundle(只是不执行),加 DEV 守卫是无副作用的纯收益。
### 1.2 源码去重
- **api.ts 显式映射**:30+ 个绑定中绝大多数与 `App` 同名,可改为 spread `App` 后仅对 `GetSettings/SaveSettings`(需类型收窄)显式覆盖;DEV 绑定缺失检查改为遍历白名单。能减约 40 行且不损失类型安全。
- **四个侧栏面板**(`TocPanel/HistoryPanel/FavPanel/FilesPanel`):共有 `panel-head` + `panel-empty` + 条目行结构,可提取 `PanelShell` + `EntryRow` 复用。
- **内联 SVG 图标**:TitleBar/TreeItem/FilesPanel 里散落约 15 个 `<svg>`,建议集中到 `icons.ts` 单一导出,便于统一描边风格与后续换图标。
- **style.css / style-md.css**:若存在重复的颜色/圆角/间距字面量,抽 `token.css` 用 CSS 变量引用(与现有 `--code-max-h-*` 变量做法一致)。
- **i18n 四语词典**:四份词典手工同步成本高。已具备 `i18n.test.ts` 的 key 一致性兜底,可再补一个脚本从 zh-CN 基准生成其余三语骨架,人工只填翻译。
### 1.3 明确不建议精简的(看似冗余、实为核心设计)
- sanitize 四件套(`common/cases/config/check`)——"配置唯一来源 + 共享用例"是刻意的 XSS 防线,合并反而破坏单一来源原则;
- `lineMap`/`data-sl`/`SlContext` 渲染隔离——分栏同步的功能根基;
- mock.ts 同形实现——无桌面环境下的验证能力;
- Go `internal/` 各包及其 `_test.go`。
## 二、MindMap 风格扩展建议
现状是单一风格:左右平衡布局 + 有机曲线。建议按"布局 / 线型 / 节点 / 配色"四维展开,且**保持零依赖**(延续项目卖点):
### 2.1 风格矩阵
**布局**
- `balanced` 左右平衡(现默认)
- `right` 经典逻辑树(全部右展开)
- `tree-down` 向下生长的层级树
- `outline` 缩进大纲式(笔记场景亲和)
- `fishbone` 鱼骨图(可选,P2)
  **连接线**:`curve`(现)/ `elbow` 圆角折线 / `straight` 直线 / `sharp` 直角——只改 path 生成函数,改动小、观感差异大,建议做 P0。
  **节点外形**:圆角卡片(现)/ 胶囊 / 括号线 / 下划线 / 简约无边框。
  **配色主题**:彩虹分支(现)/ 单色渐层 / 粉彩 / 灰阶极简 / 跟随应用 light-dark 联动——参照 Pele 用 CSS 变量即时换肤的思路(`--mm-branch-1..n`、`--mm-line`、`--mm-node-*`),每种色板分 dark/light 两套。
### 2.2 交互与持久化方案
- `MindMap.vue` 现有 `mm-tools` toolbar 加"风格"下拉,交互对齐已有的 **Mermaid 引擎下拉**(SettingsModal 中 `engine-mermaid/engine-pele` 的分段按钮模式),学习成本为零;
- 新增 `mindmapLayout / mindmapStyle` 字段持久化到 `settings.json`,缺省值向后兼容;
- 导出 SVG/PNG/复制时把当前风格**写死进产物**(颜色内联),避免导出文件依赖外部主题。
### 2.3 实现路径
`mindmap.ts` 已将 `parseMarkdown`(解析)与布局分离,顺势抽策略接口即可:
```ts
interface LayoutEngine {
  name: 'balanced' | 'right' | 'tree-down' | 'outline'
  layout(root: MMNode, opts: LayoutOptions): LayoutResult
}
```
- 每种布局一个纯函数 → 可直接进 `__tests__/` 补用例(与现有 `core.test.ts` 风格一致);
- 主题对象驱动 CSS 变量,切换风格无需重算布局(仅配色时),重算布局才走 `fit()`;
- 折叠/缩放/导出逻辑对布局无感知,基本不用动。
### 2.4 优先级建议
| 优先级 | 内容 | 理由 |
|---|---|---|
| P0 | 连接线风格 + 配色主题 | 改动小、视觉感知强 |
| P1 | `right` / `tree-down` 布局 | 覆盖 XMind 用户最常用的两种心智模型 |
| P2 | 节点外形、背景纹理(网格/点阵)、鱼骨 | 锦上添花 |
**总体结论**:代码层面值得做的是"依赖瘦身 + UI 组件去重"两类(合计约可减 1–2MB 生产 JS 与数百行重复代码),但 sanitize/同步/测试体系不应动;MindMap 扩展建议以"主题变量 + 布局策略接口"为骨架增量演进,不引入第三方图形库,守住"零依赖离线渲染"的定位。
