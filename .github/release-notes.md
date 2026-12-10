# PaperQuay v{{VERSION}}

PaperQuay is an open-source AI paper workspace for literature management, PDF reading, paper overview generation, full-text translation, inline notes, Zotero import, Agent workflows, and local RAG.

## Downloads

Download the native installer for your operating system from the Assets section below.

| Platform | Recommended asset |
| --- | --- |
| Windows | `.exe` installer or `.msi` package |
| macOS | `.dmg` package for Apple Silicon or Intel |
| Linux | Electron desktop package such as `.AppImage`, `.deb`, or `.tar.gz` |

## Highlights

- **Community Issue & Compatibility Fixes**:
  - Fixed `qwen-mt` OpenAI-compatible 400 errors during paragraph/text translation (#21) and improved custom/local MinerU API endpoint compatibility (#17).
  - Improved Reader QA chat interactions: preserved user messages after failed answers and added raw content copy for chat messages (#16).
  - Restored dark-mode structured reading, assistant sidebar, and preferences contrast across light and dark themes (#19).
  - Fixed PDF Ctrl+wheel zoom pointer drift and redraw white flashes by synchronously anchoring zoom geometry and retaining the previous zoom layer until redraw completes (#23, thanks `@keridone`).
  - Fixed unexpected PDF/block viewport scrolling when clicking paragraphs or selecting text to open translation popovers, prevented duplicate sibling category names in both UI and backend, and added floating drag preview cards and insertion indicators when dragging papers or categories.
- **Full Minimalist Desktop UI Redesign & Responsive Layout**:
  - Rebuilt the interface with a cohesive brand-teal (`#0D9488`) visual system across light and dark modes, featuring a unified 42px top bar, leftmost workspace rail, floating `14px`-rounded workspace & inspector cards, pill segmented controls (`Original / Bilingual / Translated`), borderless ghost triggers, a compact 1×3 horizontal AI pipeline, a 24-segment pill reading heatmap, auto-saving quick notes, and a 26px status bar with keyboard shortcuts (`Ctrl+K`, `/`, `↑↓`, `Enter`, `[`, `]`).
  - Improved responsive behavior across narrow split-screen windows (down to `640×480`) and ultrawide displays.
- **Built-in Free Microsoft Translate & Auto Title Translation**:
  - Integrated Microsoft Edge free translation (Zotero-style, no API key required) for full-document translation, single-block retranslation, PDF/text selection translation, and paper title translation, with automatic LaTeX formula & code protection and a live connection test button in **Settings → Translation** (#15, #24).
  - Added **Auto-Translate Titles on Import** (enabled by default, toggleable in **Settings → Translation**) so newly imported PDFs and Zotero items automatically populate translated titles for `Original / Bilingual / Translated` library views.

## Notes

- Microsoft Free Translate works out of the box without an API key; AI Overview, QA, Review, and custom OpenAI-compatible translation still use your configured model endpoint and API key in Settings.
- Release assets are generated automatically by GitHub Actions.

---

# PaperQuay v{{VERSION}} 中文说明

PaperQuay 是一个开源 AI 论文工作台，覆盖文献管理、PDF 阅读、论文概览生成、全文翻译、内联笔记、Zotero 导入、Agent 工作流和本地 RAG。

## 下载说明

请在下方 Assets 区域选择与你的操作系统对应的安装包。

| 平台 | 推荐安装包 |
| --- | --- |
| Windows | `.exe` 安装包或 `.msi` 安装包 |
| macOS | Apple Silicon 或 Intel 对应的 `.dmg` 安装包 |
| Linux | `.AppImage`、`.deb` 或 `.tar.gz` 桌面安装包 |

## 本次更新

- **Issue 问题与兼容性修复**：
  - 修复调用 `qwen-mt` 等 OpenAI 兼容翻译模型因消息角色格式报 400 的问题（#21），并增强本地/自定义 MinerU 接口部署兼容性（#17）。
  - 优化 Reader 问答消息交互：回答失败后保留用户提问内容，新增问答消息原始内容一键复制（#16）。
  - 全面修复深色模式下结构化阅读、右侧助手栏与设置界面的文字与背景对比度问题（#19）。
  - 修复 PDF 在 Ctrl+滚轮缩放时的锚点漂移与重绘白闪问题，按鼠标位置同步校准缩放定位并在新画布重绘完成前保留旧缩放层（#23，感谢 `@keridone`）。
  - 修复阅读时点击文段或划词弹出译文导致原界面意外跳动位移的问题；新增前后端同级分类防重名校验与实时行内提示；补全拖拽文献归类/排序时的跟随鼠标悬浮预览卡片与高亮落点指示。
- **整体桌面端 UI 重构与全尺寸适配**：
  - 全面重构浅/深色品牌深青绿（`#0D9488`）设计体系，采用 42px 一体化顶栏、左侧独立工作区竖栏、悬浮圆角主画布与检查器卡片、「原标题 / 双语 / 译文」滑动分段器、无边框幽灵筛选/排序、1 行 3 列水平 AI 处理流水线、24 段细胶囊圆头阅读热力图、自动保存随手笔记，以及带快捷键提示（`Ctrl+K`、`/`、`↑↓`、`Enter`、`[`、`]`）的 26px 底部状态栏。
  - 完善极小分屏（最低 `640×480`）到大屏/超宽屏的响应式自适应布局。
- **内置微软免费翻译与导入自动译名联动**：
  - 集成微软 Edge 免费批量翻译接口（类似 Zotero 翻译，免 API Key），支持全文翻译、单块重译、划词翻译与标题翻译，内置 LaTeX 公式与代码自动保护；可在 **设置 → 翻译** 独立切换引擎并一键测试连通性（#15、#24）。
  - 新增「**导入文献时自动翻译标题**」开关（默认开启），导入本地 PDF 或同步 Zotero 文献后自动批量生成译名，与文库「原标题 / 双语 / 译文」直接联动。

## 备注

- 微软免费翻译开箱即用，无需 API Key；AI 概览、问答、综述及自定义大模型翻译仍可在设置中配置兼容模型接口和 API Key 使用。
- Release 资源由 GitHub Actions 自动生成。
