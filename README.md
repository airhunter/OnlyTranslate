# OnlyTranslate · 只译

> 强大而克制，只做一件事——翻译。

[English](./README_EN.md) | 中文 | [官方网站](https://onlytranslate.top/)

只译是一款支持 Chrome、Edge 和 Firefox 的开源双语阅读浏览器扩展：覆盖网页正文、划词解析与朗读、视频字幕、本地 EPUB 电子书，以及本地和在线 PDF 文档的翻译，并尽量保留原内容的结构与阅读节奏。无需注册只译账号，也不绑定订阅；翻译服务由你自己选择。

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](./LICENSE)
[![Chrome Web Store](https://img.shields.io/badge/Chrome-Web%20Store-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/%E5%8F%AA%E8%AF%91/hiajidipndfdngigicngbkhbjolggifi?utm_source=github&utm_medium=referral&utm_campaign=readme_202608)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/Edge-Add--ons-0078D7?logo=microsoftedge&logoColor=white)](https://microsoftedge.microsoft.com/addons/detail/onlytranslate/alhgdpecglfndjbombednkkdgpagllbc)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox-Add--ons-FF7139?logo=firefoxbrowser&logoColor=white)](https://addons.mozilla.org/zh-CN/firefox/addon/onlytranslate/)

<p align="center">
  <img src="./store-assets/chrome-web-store/zh-CN/01-web-translation.png" alt="只译的真实网页识文翻译效果" width="48%" />
  <img src="./store-assets/chrome-web-store/zh-CN/02-video-subtitles.png" alt="只译的视频双语字幕效果" width="48%" />
</p>
<p align="center">
  <img src="./store-assets/chrome-web-store/zh-CN/03-ebook-reader-beta.png" alt="只译的 EPUB 翻译阅读器" width="48%" />
  <img src="./store-assets/chrome-web-store/zh-CN/04-pdf-reader-beta.png" alt="只译的 PDF 双语阅读器功能示意" width="48%" />
</p>

> 如果只译对你有帮助，欢迎点一个 ⭐ **Star** 支持项目，也让更多需要开源双语阅读工具的人发现它。

## 快速开始

1. 从对应商店安装只译：[Chrome Web Store](https://chromewebstore.google.com/detail/%E5%8F%AA%E8%AF%91/hiajidipndfdngigicngbkhbjolggifi?utm_source=github&utm_medium=referral&utm_campaign=readme_202608)、[Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/onlytranslate/alhgdpecglfndjbombednkkdgpagllbc) 或 [Firefox Add-ons](https://addons.mozilla.org/zh-CN/firefox/addon/onlytranslate/)，安装后打开需要翻译的普通网页。
2. 点击浏览器工具栏中的只译图标，在双列服务面板中选择一个可用的翻译服务。微软翻译、Google 翻译等免配置服务可直接开始；AI 服务需要先填写对应的 API Key。
3. 初次使用建议选择「双语对照 + 识文」，点击「翻译当前页面」（或使用页面悬浮球 / 快捷键 `Alt+T` / `Option+T`）。需要恢复时再次点击「还原原文」。

阅读电子书或文档时，在 Popup 底部进入「阅读与书架（Beta）」，可导入本地无 DRM 的 EPUB 或 PDF；在线 PDF 也可直接用只译阅读并加入书架。导入后既可从 Popup 继续阅读，也可以进入完整书架管理、导出、备份和恢复图书。

Popup 右上角的「更多」菜单提供清除缓存、使用帮助等入口。帮助覆盖翻译模式、划词与悬停、输入框、视频字幕、服务配置和常见问题，内置于扩展中，支持离线搜索阅读。

## 核心功能

### 网页翻译与排版

- **识文 / 全页翻译**：识文模式聚焦文章、帖子、评论等主要阅读内容，并针对 X、Threads、Hacker News 等讨论与信息流页面优化正文识别与链接 / `@提及` / 代码排版；全页模式覆盖导航、菜单、按钮等更多可见文本，同时在仅译文模式下尽量保留链接和按钮交互。
- **双语对照 / 仅译文**：保留原文便于核对和学习，或仅显示译文获得更连贯的阅读体验，内置多套译文显示样式。
- **现代网页兼容与多种入口**：支持开放 Shadow DOM 内容翻译；即使网页声明禁止整页自动翻译，仍可在当前页面手动发起翻译。可通过扩展弹窗、页面悬浮球（实时提示翻译进度、无可译内容或失败状态）、快捷键或右键菜单触发。

### 划词、解析、朗读与输入框

- **划词翻译与自适应解析**：选中词句即可在悬浮面板查看翻译；使用 AI 服务时可切换至解析视图，自动区分词条与长句，提供音标/读音、语境释义、句式结构与用法说明。
- **双引擎语音朗读**：划词面板支持原文与译文朗读，默认使用 Edge 在线语音（按语种自动匹配音色，支持性别偏好），也可随时切换为浏览器系统语音。
- **悬停与输入框翻译**：支持鼠标悬停快捷翻译，以及在网页输入框光标旁预览译文候选；候选框内可直接切换目标语言，按 `Tab` 接受后才替换原输入。

### 视频字幕翻译

- **上下文批译与原时间轴还原**：自动获取支持站点的原字幕，结合相邻字幕上下文分段翻译，并在播放时严格按各自原时间轴逐条显示双语字幕，避免后续台词提前露出。
- **低延迟播放调度**：结合播放进度调度翻译、低延迟快速模式和本地缓存，减少观看等待与重复请求。
- **主流与社交视频站支持**：覆盖 YouTube、X (Twitter)、Reddit、Teapaw 以及 Udemy / Coursera / Khan Academy 等标准 WebVTT 站点；在 X 和 Threads 的 YouTube 卡片旁提供「站内播放并翻译」，留在原帖即可观看双语字幕。

### 电子书与 PDF 双语阅读（Beta）

- **EPUB 电子书**：导入本地无 DRM 的 EPUB，支持章节自动翻译、目录、阅读进度、书签和阅读样式设置。
- **PDF 文档**：支持本地或可访问的在线 PDF，提供内嵌层级目录与缩略图导航、双语 / 仅译文 / 仅原文切换、原页对照与缩放、公式排版及图表放大查看，并可选本地版面模型优化复杂排版顺序。

### 翻译服务、语言与设置

- **丰富的翻译服务**：内置微软翻译、Google 翻译、Chrome 内置 AI 翻译（仅 Chrome）、DeepL、OpenAI、DeepSeek、Gemini、Claude、Kimi、智谱、MiniMax、阶跃星辰、SiliconCloud、Grok、NewAPI 等预设，并支持添加多个自定义服务（兼容 OpenAI 与 Anthropic 协议）、自动拉取模型列表，以及自动兼容 B 站 Index-Translate 接口。
- **多语言与中文变体控制**：支持 13 种常用目标语言（简体中文、繁體中文、English、日本語、한국어、Français、Русский、Español、Deutsch、Português、Italiano、Bahasa Indonesia、Tiếng Việt）；支持默认目标语言与互译语言的双向互译，新增「简繁互译」开关（默认关闭，简繁中文视为同语种自动跳过；开启后互译），并支持按服务单独控制 AI 思考模式。
- **多语言界面与离线帮助**：提供简体中文、English、繁體中文、日本語四种界面语言和可搜索的离线帮助与界面截图。

## 翻译范围怎么选

- **识文**：适合文章、博客、帖子、评论和长内容。它会优先寻找主要阅读区域，减少菜单、导航等周边信息的干扰。
- **全页**：适合文档、后台、论坛、工具站和信息密集页面。它会翻译导航、菜单、按钮等更多可见内容，同时尽量保留页面结构和交互。

如果识文模式出现漏翻，可以切换到全页后重新翻译；动态加载的内容可以滚动到可见区域后再次触发翻译；若网页本身设置了禁止自动翻译，也可以手动点击翻译当前页面。

## 支持平台

网页翻译适用于大多数普通网页。浏览器内部页、扩展商店、安全受限页面和部分嵌入内容可能不允许扩展运行。

| 平台 | 视频字幕翻译 | 网页翻译 | 说明 |
|------|--------------|----------|------|
| YouTube | ✅ | ✅ | 自动识别字幕轨道并双语显示 |
| X (Twitter) | ✅ | ✅ | 支持原生视频字幕；YouTube 卡片支持「站内播放并翻译」 |
| Threads | ✅（YouTube 卡片） | ✅ | 帖子中的 YouTube 卡片支持「站内播放并翻译」 |
| Reddit | ✅ | ✅ | 支持原生视频可用字幕，在原帖内查看双语字幕 |
| Teapaw | ✅ | ✅ | 支持原生视频可用字幕自动翻译 |
| Udemy / Coursera / Khan Academy | ✅ | ✅ | 通过通用 WebVTT 字幕能力支持，同样覆盖其他标准 VTT 视频站 |
| 通用网页 | 视站点而定（标准 WebVTT） | ✅ | 识文 / 全页双模式 |

视频字幕翻译依赖视频本身提供可读取的原字幕轨道。

## 阅读与书架（Beta）

从 Popup 底部进入「阅读与书架」，可以导入 EPUB/PDF、查看最近阅读和继续打开图书。完整书架支持管理图书、导出原文件，以及备份和恢复本地书架。

### EPUB 电子书

导入本地无 DRM 的 EPUB 后，在阅读时自动翻译当前章节；支持目录导航、阅读进度、位置书签，以及主题、字号、行距、段间距和页面宽度设置；段落默认沿用原书样式，左侧栏可收起。本章译完并读过一半后，默认在后台提前翻译下一章，可在「阅读设置」中关闭。

### PDF 文档

- **打开与保存**：从「阅读与书架」导入本地 PDF；浏览在线 PDF 时，可从扩展弹窗选择「用只译阅读此 PDF」，也可右键打开 PDF 链接。在线文档需要能够直接访问，打开后可加入书架继续阅读。
- **阅读与对照**：顶部可直接切换双语、仅译文和仅原文；左侧支持切换目录与页面缩略图；有内嵌目录时默认展示可展开的层级目录，点击章节可定位到对应页和位置；没有内嵌目录时使用缩略图跳页。原页预览可收起，原页与阅读流之间的宽度可拖动调整；左侧栏也可收起。支持主题、字号、行距、段间距和页面宽度设置。当前页译完后，默认在后台提前翻译后 1 页，可在「阅读设置」中改为后 3 页或关闭。
- **论文与公式**：尝试合并跨栏、跨页续段，减少段落碎片；段内公式支持数学排版，独立公式和图表保留原始图像，并支持双击放大查看。复杂文档的解析效果仍取决于原文件结构。
- **翻页与缩放**：用 `←` / `→` 切换页面；在原页区域按住 `Ctrl` / `⌘` 并滚动鼠标滚轮，可围绕指针缩放原页。
- **可选版面模型**：默认使用无需额外下载的基础版面分析。复杂 PDF 可从阅读器顶部的版面模型入口主动下载约 23 MB 的 PP-DocLayout-M 本地模型；模型校验后保存在扩展私有存储，可随时删除。未安装、下载失败或运行失败时会自动回退基础分析。
- **文件与限制**：「更多」菜单可导出 PDF 原文件。翻译依赖页面中可提取的文字；纯扫描页可能无法翻译，可选版面模型不提供 OCR 文字识别。

### 本地存储与使用边界

- 支持本地无 DRM 的 EPUB、PDF，以及将可访问的在线 PDF 保存到书架；暂不支持 MOBI 或受 DRM/密码保护的图书。
- 图书、阅读进度和 EPUB 书签保存在当前浏览器配置中；可以从完整书架备份和恢复这些数据，但暂不提供云同步、笔记或 AI 分析。
- EPUB/PDF 原文件不会发送给翻译服务或版面模型托管方；开始翻译后，提取出的待翻译文字会发送给当前选择的翻译服务。仅原文模式不会预先发送文本进行翻译。
- 移除图书会同时删除对应的阅读进度和书签；卸载扩展或清除扩展数据也会丢失本地书架，请先使用「备份书架」。
- 关闭扩展后仍可阅读已导入图书，但自动翻译会暂停。

## 隐私与费用

完整说明见 [隐私政策](./PRIVACY.md)。核心原则如下：

- 只译本身免费、开源，不向项目方自动收集浏览历史、翻译内容或日常使用统计；所有配置保存在浏览器本地。
- 使用在线翻译服务时，待翻译文本会直接发送给你选择的服务商，并受该服务商的隐私政策约束。
- 朗读功能使用「Edge 在线语音」并点击朗读/试听时，对应文本会直接发送至 Microsoft 语音合成服务生成音频；也可随时切换为本地系统语音。
- 导入的 EPUB/PDF、阅读进度、书签和可选 PDF 版面模型保存在浏览器本地；只有需要翻译的文字会发送给所选翻译服务。
- Chrome 内置翻译在浏览器本地处理，但是否可用取决于 Chrome 版本、语言组合和本地模型状态。
- 部分在线服务需要 API Key，并可能按各自规则收费。只译不会代替服务商管理账户、额度或账单。
- 翻译结果和视频字幕可能缓存在本地以减少重复请求（视频字幕缓存最长保留 30 天，无痕窗口不读写持久缓存），可随时通过 Popup 右上角「更多」菜单中的「清除缓存」删除。
- 扩展会在本地滚动保留最多 5 次、24 小时内的翻译性能诊断（不含原文、译文、API Key 或自定义接口地址），仅在你主动提交私下反馈并勾选附带时才会发送。

## 安装

### 浏览器扩展商店

- [Chrome Web Store](https://chromewebstore.google.com/detail/%E5%8F%AA%E8%AF%91/hiajidipndfdngigicngbkhbjolggifi?utm_source=github&utm_medium=referral&utm_campaign=readme_202608)
- [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/onlytranslate/alhgdpecglfndjbombednkkdgpagllbc)
- [Firefox Add-ons](https://addons.mozilla.org/zh-CN/firefox/addon/onlytranslate/)

### GitHub Releases 手动安装

前往 [Releases](https://github.com/airhunter/OnlyTranslate/releases)，按浏览器选择 `OnlyTranslate-v<version>-chrome.zip`、`OnlyTranslate-v<version>-edge.zip` 或 `OnlyTranslate-v<version>-firefox.zip`。旧版本的附件可能尚未包含全部浏览器包。

- **Chrome / Edge**：解压对应的 ZIP，分别打开 `chrome://extensions/` 或 `edge://extensions/`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择含有 `manifest.json` 的解压目录。
- **Firefox 开发测试**：正式使用请从上方的 Firefox Add-ons 安装。GitHub Release 中的 Firefox ZIP 可在 `about:debugging#/runtime/this-firefox` 通过「临时载入附加组件」加载；重启 Firefox 后需要重新载入。参见 [Mozilla 的临时安装说明](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)。

## 开发

```bash
# 安装依赖
corepack pnpm install

# 开发模式（Chrome）
corepack pnpm dev

# 类型检查与完整测试
corepack pnpm verify

# 构建 Chrome 版本，打包 Chrome、Edge 和 Firefox
corepack pnpm build
corepack pnpm zip:all
```

项目在 `package.json` 中声明了 pnpm 版本。建议使用 `corepack pnpm ...`，确保脚本使用项目声明的包管理器版本和本地依赖。

本地截图和诊断报告放在 `output/`，翻译跑分结果放在 `benchmark-results/`。开发模式会跳过这些产物目录、`.playwright-cli/`、`coverage/` 和 `.pnpm-store/` 的文件监听。

正式发布流程见 [发布说明](RELEASE.md)。

开发模式请在 Chrome 开发者模式中加载 `.output/chrome-mv3-dev`；生产构建请加载 `.output/chrome-mv3`，不要混用两个输出目录。

技术栈：[WXT](https://wxt.dev/) + [Vue 3](https://vuejs.org/) + TypeScript，Manifest V3。

产品改进方向与实施状态见 [产品路线图](./ROADMAP.md)；已发布功能见 [更新日志](./CHANGELOG.md)。

## 反馈问题

如果遇到无法翻译、页面漏翻或字幕异常，请先查看扩展内帮助；仍未解决时，可以通过以下方式反馈：

- **GitHub Issues**：前往 [GitHub Issues](https://github.com/airhunter/OnlyTranslate/issues) 提交公开问题或建议。
- **扩展内私下反馈**：在扩展设置 / 反馈入口中提交；默认不附带网页地址、性能诊断或联系邮箱，按实际勾选内容请求相应权限。

## 致谢与项目来源

OnlyTranslate 基于 [FluentRead（流畅阅读）](https://github.com/Bistutu/FluentRead) 开发。在保留核心网页翻译能力的基础上，重点补充了视频字幕翻译、EPUB 与 PDF 双语阅读、识文 / 全页切换和更精简的设置体验。感谢原作者及所有贡献者的开源工作。

OnlyTranslate 的视频字幕时间轴改进借鉴了 Montage Subtitle Translator 的思路。相邻字幕在翻译时共享上下文，在播放时按各自的时间显示。感谢蒙太奇字幕社区分享这套做法。[MontageSubs/subtitle-translator](https://github.com/MontageSubs/subtitle-translator)

OnlyTranslate 的 EPUB 阅读功能在设计与实现过程中参考了 [taylorren/ai-reader](https://github.com/taylorren/ai-reader)。感谢该项目及其贡献者分享的开源思路与实践。

PDF 语义版面分析使用 PaddleOCR 的 PP-DocLayout-M 模型和 ONNX Runtime Web。模型为用户主动下载的可选资源，详细来源、校验值和授权信息见 [THIRD_PARTY_NOTICES.md](./public/THIRD_PARTY_NOTICES.md)。

感谢 [LINUX DO](https://linux.do/) 社区为开源项目交流与共建提供空间。

## 开源协议

本项目遵循 [GNU GPL v3.0](./LICENSE) 协议开源。
