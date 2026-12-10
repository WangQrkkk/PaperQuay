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

- **Refined Minimalist Desktop UI & Responsive Layout**: Rebuilt PaperQuay with a cohesive brand-teal (`#0D9488`) visual system across light and dark modes, featuring a unified 42px top bar, floating `14px`-rounded workspace & inspector cards, pill segmented controls (`Original / Bilingual / Translated`), borderless ghost triggers, compact 3-column horizontal AI pipeline, 24-segment pill reading heatmap, auto-saving quick notes, a 26px status bar with keyboard shortcuts (`Ctrl+K`, `/`, `↑↓`, `Enter`, `[`, `]`), and responsive support down to `640×480`.
- **Built-in Free Microsoft Translate (Zotero-style, No API Key)**: Added Microsoft Edge free translation support for full-document translation, block retranslation, PDF/text selection translation, and paper title translation—with automatic LaTeX formula & code protection and an independent engine toggle + live test button in Settings → Translation.
- **Auto-Translate Titles on Import**: Automatically translates newly imported PDF and Zotero paper titles in the background (enabled by default, configurable in Settings → Translation) to seamlessly power Original / Bilingual / Translated library views.
- **Smoother Reading & Library Interactions**: Fixed unexpected PDF/block viewport scrolling when opening paragraph or selection translation popovers; added frontend & backend duplicate category name validation; and added floating drag preview cards and insertion indicators when dragging papers or categories.

## Notes

- Microsoft Free Translate works out of the box without an API key; AI Overview, QA, Review, and OpenAI-compatible translation still use your configured model endpoint and API key in Settings.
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

- **全新极简桌面 UI 与全尺寸响应式适配**：全面升级浅/深色品牌深青绿（`#0D9488`）设计令牌，采用 42px 一体化顶栏、悬浮圆角主画布与检查器卡片、「原标题 / 双语 / 译文」滑动分段器、无边框幽灵筛选/排序、1 行 3 列水平 AI 处理流水线、24 段细胶囊阅读热力图、自动保存随手笔记、26px 底部状态栏与快捷键（`Ctrl+K`、`/`、`↑↓`、`Enter`、`[`、`]`），并支持最小 `640×480` 窗口自适应。
- **内置微软免费翻译（类似 Zotero，免 API Key）**：接入微软 Edge 免费批量翻译接口，支持全文翻译、单块重译、划词翻译与标题翻译，内置 LaTeX 公式与代码自动保护；可在「设置 → 翻译」独立切换微软免费翻译或 AI 大模型，并提供一键连通测试。
- **导入文献自动翻译标题**：新增本地 PDF 或同步 Zotero 文献后，后台自动批量生成译名并与文库「原标题 / 双语 / 译文」联动（默认开启，可在「设置 → 翻译」开关）。
- **阅读与文库交互修复**：修复阅读时点击文段或划词弹出译文导致页面意外跳动的问题；新增前后端同级分类防重名校验；新增拖拽文献归类/排序时的跟随鼠标悬浮预览卡片与高亮落点指示。

## 备注

- 微软免费翻译开箱即用，无需 API Key；AI 概览、问答、综述和自定义大模型翻译仍可在设置中配置兼容接口使用。
- Release 资源由 GitHub Actions 自动生成。
