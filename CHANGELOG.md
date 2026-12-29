# Changelog

# [1.18.0](https://github.com/airhunter/OnlyTranslate/compare/v1.17.0...v1.18.0) (2026-12-29)


### Bug Fixes

* **content:** 修复 GitHub 子目录 README 等页面悬停翻译不生效 ([a78b2d2](https://github.com/airhunter/OnlyTranslate/commit/a78b2d2b9834343ac55530ab64ccfc50901e2f77))
* **content:** 修复表格中夹有行内代码的单元格漏翻 ([9ae079f](https://github.com/airhunter/OnlyTranslate/commit/9ae079fa1c1c75cfc9b94975e2f17672371720bb))
* **content:** 支持翻译 GitHub README 表格中的说明文字 ([a8fefa7](https://github.com/airhunter/OnlyTranslate/commit/a8fefa73e40021e16e9576943ea018c123b7a143))
* **service:** 适配 OpenAI、Claude 和 Gemini 新模型的请求参数 ([8f347ed](https://github.com/airhunter/OnlyTranslate/commit/8f347ed693f35fafb902bcd969b2dbacdf179ed2))
* **service:** 修复 Gemini 和 MiniMax 测试连接提示未找到服务地址 ([c01a1ca](https://github.com/airhunter/OnlyTranslate/commit/c01a1ca25205af4b471bd4fad70cd5d9e4fba0cf))
* **service:** 修正 B 站翻译模型推荐和连接测试误判 ([d41d087](https://github.com/airhunter/OnlyTranslate/commit/d41d087de2fd1a89ae389fc05f3a823c8a748ffe))


### Features

* **ebook:** 支持收起侧栏并调整段间距和页面宽度 ([1b462a3](https://github.com/airhunter/OnlyTranslate/commit/1b462a37b788066cf035c0df9760500432da351d))
* **ebook:** 支持提前翻译下一章 ([519cd0b](https://github.com/airhunter/OnlyTranslate/commit/519cd0ba6fcf93921b37b2d2a77fe6f34390a98f))
* **options:** 添加越南语翻译目标语言 ([d917e03](https://github.com/airhunter/OnlyTranslate/commit/d917e03b5d89f377f76cd9780157f818df1be12a))
* **pdf:** 支持收起侧栏并调整段间距和页面宽度 ([37d14d5](https://github.com/airhunter/OnlyTranslate/commit/37d14d53b4a0d0e794ca74b8fbfed659132cbd35)), closes [#13](https://github.com/airhunter/OnlyTranslate/issues/13)
* **pdf:** 支持提前翻译后续页面 ([653c421](https://github.com/airhunter/OnlyTranslate/commit/653c4215c3ea6adb463424069c829c06d4ff6af8)), closes [#13](https://github.com/airhunter/OnlyTranslate/issues/13)
* **reader:** 翻译失败时显示原因并提供重试和设置入口 ([13d6bca](https://github.com/airhunter/OnlyTranslate/commit/13d6bcaf5139d8b5295379be7852bf91a3636b35))
* **service:** 厂商限流时暂停整页翻译并由用户决定是否继续 ([fc10df1](https://github.com/airhunter/OnlyTranslate/commit/fc10df171e43346720d56c4ea913a84184ecd64f))
* **service:** 内容审核拒绝时提示并非扩展故障 ([6d35e55](https://github.com/airhunter/OnlyTranslate/commit/6d35e5563e299edc611713d20e69c1e9f7512c58))
* **video:** 厂商限流时暂停字幕翻译并由用户决定是否继续 ([58fe968](https://github.com/airhunter/OnlyTranslate/commit/58fe968d74c11f68e477b410d33d824b5b360c09))
* **video:** 新增视频字幕翻译快捷键 ([c58298c](https://github.com/airhunter/OnlyTranslate/commit/c58298cec57a108f56daba970542140af7b67775))

# [1.17.0](https://github.com/airhunter/OnlyTranslate/compare/v1.16.1...v1.17.0) (2026-12-09)


### Bug Fixes

* **content:** 修复 chrisloy.dev 文章标题区译文与原文重叠 ([624f7bf](https://github.com/airhunter/OnlyTranslate/commit/624f7bf4f0caf1fcf1d882213c1a2cf5817263c2))
* **content:** 忽略由标题文字生成的锚点 id，避免正文小标题被误判为界面 ([0b241cb](https://github.com/airhunter/OnlyTranslate/commit/0b241cb83fadb7978099c54b18162e98890c068e))
* **content:** 推广按钮只影响所在分支，避免文章头部标题和导语被整块跳过 ([f151f5e](https://github.com/airhunter/OnlyTranslate/commit/f151f5eb2d9c1362c7988685cd7917274d5e45b4))
* **content:** 识别弹窗中的帖子与评论，避免社交平台帖子提示无可翻译内容 ([75d70a2](https://github.com/airhunter/OnlyTranslate/commit/75d70a26370d1040151aec1d2a9061b69e8e1443))
* **video:** 按原时间轴显示批译字幕 ([2e3aa15](https://github.com/airhunter/OnlyTranslate/commit/2e3aa157d00aa45ced5d5fc6f657c3fc60de66a3))


### Features

* **options:** 区分简繁中文并新增简繁互译开关 ([b8f41ca](https://github.com/airhunter/OnlyTranslate/commit/b8f41ca5aaff4d9d35075681b4bc1172ebad2629)), closes [#16](https://github.com/airhunter/OnlyTranslate/issues/16)

## [1.16.1](https://github.com/airhunter/OnlyTranslate/compare/v1.16.0...v1.16.1) (2026-11-30)


### Bug Fixes

* **content:** 识别无 h1 页面中与标题一致的 h2 并修复译文闪烁 ([02b9cc8](https://github.com/airhunter/OnlyTranslate/commit/02b9cc801e57e3288679ea1466f0d5e6ef0ce24d))
* **video:** 避免网页翻译重复翻译视频字幕层 ([2bb754b](https://github.com/airhunter/OnlyTranslate/commit/2bb754be4357b8dc78174ce57739874e86f7b4af))

# [1.16.0](https://github.com/airhunter/OnlyTranslate/compare/v1.15.0...v1.16.0) (2026-11-20)


### Bug Fixes

* **content:** 修复 MDN 漏译与 Hacker News 评论排版 ([84714cb](https://github.com/airhunter/OnlyTranslate/commit/84714cbe78685aac0645b5736ecfb0bc62f949cf))
* **content:** 修复 Teapaw 首页公告漏译和悬浮按钮变形 ([91cbe76](https://github.com/airhunter/OnlyTranslate/commit/91cbe76c062668d8655b1fdeacab845205a7bdae))


### Features

* **translation:** 接入 Reddit 原生视频字幕翻译并改进网页翻译 ([0816ed3](https://github.com/airhunter/OnlyTranslate/commit/0816ed345aeca345860188760e495e93d15ccbbc))


### Performance Improvements

* **dev:** 缩小开发模式文件监听范围 ([e62f5c4](https://github.com/airhunter/OnlyTranslate/commit/e62f5c48667bb6fede839405ad7ee16ccc107a40))

# [1.15.0](https://github.com/airhunter/OnlyTranslate/compare/v1.14.0...v1.15.0) (2026-11-09)


### Bug Fixes

* **content:** 补齐识文模式下标题旁的介绍段落 ([d295853](https://github.com/airhunter/OnlyTranslate/commit/d2958536f1ba2864e17952e553fa93b34a1d85d5))
* **content:** 修复 Alt+T 快捷键漏触发和长按重复切换 ([2f3f575](https://github.com/airhunter/OnlyTranslate/commit/2f3f575ffa559b1ce5e0c4662334c7c6b9c2b44c))


### Features

* **video:** 支持 X 和 Teapaw 视频字幕自动翻译 ([368b2b6](https://github.com/airhunter/OnlyTranslate/commit/368b2b6a949608afde98de9b796f756628617fbe))
* **video:** 支持在 X 和 Threads 站内播放并翻译 YouTube 视频 ([cc7ef01](https://github.com/airhunter/OnlyTranslate/commit/cc7ef0180a3d021d184553ddfd0016a2e913abd1))

# [1.14.0](https://github.com/airhunter/OnlyTranslate/compare/v1.13.0...v1.14.0) (2026-10-30)


### Bug Fixes

* **content:** 保留 X 和 Threads 识文译文中的链接实体 ([12a99cb](https://github.com/airhunter/OnlyTranslate/commit/12a99cbc48312c6743296a4dac17b9bdde62c57f))
* **content:** 修复 PoTown 商品页识文正文漏翻 ([e0c3c97](https://github.com/airhunter/OnlyTranslate/commit/e0c3c972ff526e4b8d3916df6eef247626537ad8))
* **content:** 修复 X 正文识别及作者与界面误翻 ([3a7019b](https://github.com/airhunter/OnlyTranslate/commit/3a7019b1579d8fa4da41026c8e2af8315d7a9d62))
* **content:** 完善全页翻译布局并补齐插槽菜单 ([87e8412](https://github.com/airhunter/OnlyTranslate/commit/87e8412d6ba8193601442807e8900f2bd6ee93c1))
* **content:** 通用识别表单内的商品正文 ([1fde71d](https://github.com/airhunter/OnlyTranslate/commit/1fde71d2572b7e1a5bee1655df3d007b3bb36f83))
* **popup:** 优化服务分组与双列选择体验 ([b087a55](https://github.com/airhunter/OnlyTranslate/commit/b087a5518d26f76d3cc244b3df760712a3569823))
* **tts:** 默认使用 Edge 语音并修正音色匹配与失败提示 ([d8569f3](https://github.com/airhunter/OnlyTranslate/commit/d8569f394868537741899b260cfcc5598942e15e))


### Features

* **content:** 完成全页翻译第一阶段并修复双语布局 ([369be43](https://github.com/airhunter/OnlyTranslate/commit/369be4389de00ddd16a0849821196b868eec2a51))
* **content:** 适配 Threads 帖子与回复正文翻译 ([637af6b](https://github.com/airhunter/OnlyTranslate/commit/637af6b777be6d4cc90b4ace3a172a146e930d3d))

# [1.13.0](https://github.com/airhunter/OnlyTranslate/compare/v1.12.0...v1.13.0) (2026-10-13)


### Bug Fixes

* **content:** 修复猎聘识文模式漏翻超长职位描述 ([e2e13ff](https://github.com/airhunter/OnlyTranslate/commit/e2e13ffd2bc8d5d7bfb26df31463813d8ee3b2dd))


### Features

* **pdf:** 支持内嵌目录导航并优化侧栏缩略图 ([1186b10](https://github.com/airhunter/OnlyTranslate/commit/1186b108b5cb0871d8c19e4b2f3e9e916146ead3))
* **service:** 自动适配自定义服务中的 B 站翻译接口 ([162130f](https://github.com/airhunter/OnlyTranslate/commit/162130f54d1519ad5e5749cc566e4ac3ae2fc2ca))

# [1.12.0](https://github.com/airhunter/OnlyTranslate/compare/v1.11.1...v1.12.0) (2026-10-02)


### Bug Fixes

* **build:** 完善跨浏览器构建与服务适配 ([f66a4a4](https://github.com/airhunter/OnlyTranslate/commit/f66a4a43983cd08a4a96448bf8847caecafc7c6b))
* **content:** 修复 Google AI 模式回答漏译与译文混排 ([534e17c](https://github.com/airhunter/OnlyTranslate/commit/534e17c745924e93a8a979d6338bb200f0c6f714))
* **content:** 修复 Quora 标题正文和评论漏译 ([1db3f2e](https://github.com/airhunter/OnlyTranslate/commit/1db3f2ee14c7acf7639a7e81d56e96a92dcc858b))
* **content:** 修复苹果商店识文译文字色 ([e7e8915](https://github.com/airhunter/OnlyTranslate/commit/e7e8915728e0dcbaf15597318da0b941017cc2c5))
* **content:** 修复语义标题讨论页的智能翻译范围 ([0fe6d62](https://github.com/airhunter/OnlyTranslate/commit/0fe6d6251b3a42f89996f60d8b61e9d077c0dffb))
* **content:** 以通用规则覆盖简短讨论页并移除站点特例 ([5b69a94](https://github.com/airhunter/OnlyTranslate/commit/5b69a9404a7e6ee5e5e787a294bc4af01ba16da5))
* **ebook:** 修复 Firefox 中 EPUB 章节空白 ([288174b](https://github.com/airhunter/OnlyTranslate/commit/288174b4499c2341bf6feb178f4ef6b6b11a2a89))
* **ui:** 修复微软后台翻译与悬浮球变形 ([843d64c](https://github.com/airhunter/OnlyTranslate/commit/843d64c7b08cb12c03108d708d1f3e5980a719d2))


### Features

* **feedback:** 按反馈内容申请数据收集权限 ([5af8034](https://github.com/airhunter/OnlyTranslate/commit/5af803468c3e6d2461717dabf20c201cd75b9759))
* **options:** 增加常用目标语言 ([2d72e0c](https://github.com/airhunter/OnlyTranslate/commit/2d72e0c6fd893fabd9358c22c82a32fd56ecdb6a))
* **release:** 支持三浏览器发布包并更新安装说明 ([3a628be](https://github.com/airhunter/OnlyTranslate/commit/3a628be7a6e3b6de9cf1ee0a746490bd7e30bb8b))

## [1.11.1](https://github.com/airhunter/OnlyTranslate/compare/v1.11.0...v1.11.1) (2026-09-18)


### Bug Fixes

* **content:** 修复 DEV.to 文章标题漏译 ([0778567](https://github.com/airhunter/OnlyTranslate/commit/0778567354cc441596a193f83d7cbc19a1dff55b))
* **content:** 修复 Exercism 练习说明漏译 ([a61de45](https://github.com/airhunter/OnlyTranslate/commit/a61de45bddf755d6af22c1b8f064ee4c1e5f2f44))
* **content:** 修复 Maxwell Forbes 旁注重复翻译 ([bee1c0c](https://github.com/airhunter/OnlyTranslate/commit/bee1c0c6201e5e2066ceeef64a8085e00942a5f8))
* **content:** 修复多段引用译文合并显示 ([f472375](https://github.com/airhunter/OnlyTranslate/commit/f4723758201d6b1dd273d780338094eb423386d0))

# [1.11.0](https://github.com/airhunter/OnlyTranslate/compare/v1.10.0...v1.11.0) (2026-09-07)


### Bug Fixes

* **content:** 避免双语模式重复显示相同译文 ([8a2a882](https://github.com/airhunter/OnlyTranslate/commit/8a2a882482c11beb90066397134c48322a3e161d)), closes [#6](https://github.com/airhunter/OnlyTranslate/issues/6)
* **content:** 修复动态页面翻译生命周期失效 ([9d7b3b9](https://github.com/airhunter/OnlyTranslate/commit/9d7b3b92839c1e31dc2a6b650452338b58efb485))
* **content:** 修复正文漏译与推广内容误判 ([1b6440c](https://github.com/airhunter/OnlyTranslate/commit/1b6440c406e2aa93bff9abc9d73c976a2a3a7cc4))


### Features

* **content:** 支持开放 Shadow DOM 完整翻译 ([5968716](https://github.com/airhunter/OnlyTranslate/commit/596871661cf209b17f57a0fd07a7c741d567bff3))
* **options:** 添加印尼语翻译目标语言 ([db58da3](https://github.com/airhunter/OnlyTranslate/commit/db58da34b314773efe9ac5a81b466a53c328a0a4)), closes [#4](https://github.com/airhunter/OnlyTranslate/issues/4)

# [1.10.0](https://github.com/airhunter/OnlyTranslate/compare/v1.9.0...v1.10.0) (2026-09-01)


### Features

* **pdf:** 完善公式识别与原页缩放 ([7df3b2a](https://github.com/airhunter/OnlyTranslate/commit/7df3b2aed7e964b062db0c575864d52224afec17))
* **pdf:** 完善阅读布局与公式显示 ([c356fea](https://github.com/airhunter/OnlyTranslate/commit/c356fea45fc669872ead61bdd79d183adcbfe6b7))

# [1.9.0](https://github.com/airhunter/OnlyTranslate/compare/v1.8.2...v1.9.0) (2026-09-01)


### Bug Fixes

* **content:** 忽略隐藏内容并识别摘要块 ([a9be07f](https://github.com/airhunter/OnlyTranslate/commit/a9be07fe77fda4db1fd2cd705f685bb05439fca4))
* **content:** 支持 Google 仅译文模式 ([94676d7](https://github.com/airhunter/OnlyTranslate/commit/94676d74e88bcad250cb2c5a806e533c01fc8bb4))
* **service:** 移除第三方 Google 翻译密钥 ([76989c5](https://github.com/airhunter/OnlyTranslate/commit/76989c54023eb43e07591f2835f70287a668d167))


### Features

* **content:** 支持 Google 与微软仅译文模式 ([fbda838](https://github.com/airhunter/OnlyTranslate/commit/fbda838ea50742454662e7fe568c02628e28ff68))
* **options:** 自动加载模型列表并统一保存体验 ([20e921d](https://github.com/airhunter/OnlyTranslate/commit/20e921d7e1e917ea8eb14c203517fc0007885e5f))
* **pdf:** 加入本地语义重排实验能力 ([e47962b](https://github.com/airhunter/OnlyTranslate/commit/e47962b4832c9e88795e3cc6a1ca7b4b363d51f7))
* **pdf:** 完善本地 PDF 双语阅读与书架整合 ([16b2634](https://github.com/airhunter/OnlyTranslate/commit/16b26342fbb127a9b65d433d22a0feff09b2ed59))
* **release:** 完善可选模型并优化内容脚本加载 ([63aff2d](https://github.com/airhunter/OnlyTranslate/commit/63aff2d32ab9efd175317a3263441ee23cf52ff7))
* **selection:** 优化划词翻译与解析切换 ([f58f666](https://github.com/airhunter/OnlyTranslate/commit/f58f666798c6fd41a8312c310106186990d57dda))
* **translation:** 收敛默认翻译并增强划词防护 ([0765e71](https://github.com/airhunter/OnlyTranslate/commit/0765e7132996d0bf50586cbdaf6b9eb6b2cbcce3))
* **translation:** 应用低成本上下文翻译方案 ([fd4f503](https://github.com/airhunter/OnlyTranslate/commit/fd4f503e1a0c8ac6cdc8c82412f1089068ccfb09))
* **translation:** 优化上下文感知翻译策略 ([ac56dcd](https://github.com/airhunter/OnlyTranslate/commit/ac56dcdc50c42698ced4f6092aae085a4b448d0f))

## [1.8.2](https://github.com/airhunter/OnlyTranslate/compare/v1.8.1...v1.8.2) (2026-08-24)


### Bug Fixes

* **content:** 优化扩展上下文失效提示 ([389331a](https://github.com/airhunter/OnlyTranslate/commit/389331aa30c1b1fb6a83ae0d14941a31cc8a7376))
* **content:** 修复博客页头文章标题漏译 ([2a235f5](https://github.com/airhunter/OnlyTranslate/commit/2a235f5a83b2311b342b28704009ec4162310584))
* **content:** 修复识文模式正文与标题漏译 ([7e105ed](https://github.com/airhunter/OnlyTranslate/commit/7e105ed452fe131d0abaee2a8ba6f504bd949ef2))
* **content:** 支持 br 分隔内容逐段翻译 ([e9b051c](https://github.com/airhunter/OnlyTranslate/commit/e9b051cb23f5dc2daa2dedeccc386e9f813a1f20))
* **content:** 收紧 GitHub 页面翻译范围 ([4dd89f4](https://github.com/airhunter/OnlyTranslate/commit/4dd89f4661af734e6eb84c1807e08d9ac8317c09))
* **selection:** 避免无效选区触发划词工具栏 ([e33d945](https://github.com/airhunter/OnlyTranslate/commit/e33d945571d08c9f9c9165649f445d3baf8114a0))

## [1.8.1](https://github.com/airhunter/OnlyTranslate/compare/v1.8.0...v1.8.1) (2026-08-20)


### Bug Fixes

* **content:** 修复 Mempko 文章主副标题漏译 ([b4b1cb9](https://github.com/airhunter/OnlyTranslate/commit/b4b1cb96e3f01c5a5428a4ae7e5f06bd7287815c))
* **content:** 修复复杂页面的双语翻译兼容问题 ([d93833d](https://github.com/airhunter/OnlyTranslate/commit/d93833d412823dc79cd6e5ec5207b10b1123880a))
* **ebook:** 支持点击封面阅读并优化书架名称 ([3f5f16e](https://github.com/airhunter/OnlyTranslate/commit/3f5f16e8d94bc7f8f04add9264b804032c70d1b3))
* **privacy:** 补充在线语音数据处理披露 ([ec3b16c](https://github.com/airhunter/OnlyTranslate/commit/ec3b16c4a6514f282d68d4d9eb3c771d708afb4c))
* **reddit:** 修复展开帖正文译文被强制内联 ([f19dbf0](https://github.com/airhunter/OnlyTranslate/commit/f19dbf07aa58594c743d03ef5808aef640249290))


### Performance Improvements

* **content:** 优化 GitHub 长页面翻译扫描 ([87f37fd](https://github.com/airhunter/OnlyTranslate/commit/87f37fd3697da6165635a5a2b06b383c83548474))

# [1.8.0](https://github.com/airhunter/OnlyTranslate/compare/v1.7.0...v1.8.0) (2026-08-15)


### Bug Fixes

* **build:** 修复开发依赖安全漏洞 ([9a160e4](https://github.com/airhunter/OnlyTranslate/commit/9a160e4cd2de5431d4442af5063c50e3732af539))
* **content:** 修复 WSJ 文章标题漏译 ([40d123a](https://github.com/airhunter/OnlyTranslate/commit/40d123a6cb3688224e5e21b3938c4d550c2c86b5))
* **content:** 收敛扩展重载后的整页翻译失败 ([b6a3223](https://github.com/airhunter/OnlyTranslate/commit/b6a322377d051921ceaa80d787f5c882c711629e))
* **content:** 更新 HTML 格式化依赖 ([c087129](https://github.com/airhunter/OnlyTranslate/commit/c0871296423d9f777456839f951f590658f75cca))
* **content:** 隔离划词翻译界面并收紧请求生命周期 ([c767c06](https://github.com/airhunter/OnlyTranslate/commit/c767c061ffac1456e8845d1c4b17c5d1fea10f8b))
* **deps:** 更新第一批安全依赖 ([7884ec6](https://github.com/airhunter/OnlyTranslate/commit/7884ec6c1ea183747e54ed6e722426b7458475ba))
* **ebook:** 更新 EPUB XML 解析依赖 ([baca930](https://github.com/airhunter/OnlyTranslate/commit/baca9308dad0201b892a87938c94d228f47fdfb4))


### Features

* **content:** 增加自适应划词解析 ([af2462a](https://github.com/airhunter/OnlyTranslate/commit/af2462a62e07f96f0cec082110eaf8bce06c5fb2))
* **content:** 完善划词翻译与朗读设置 ([92f6fec](https://github.com/airhunter/OnlyTranslate/commit/92f6fecb168da8abfb6e63c3860092a9265ed871))
* **content:** 重做划词翻译交互并增加双引擎朗读 ([0268b28](https://github.com/airhunter/OnlyTranslate/commit/0268b2862dbff0a324806638a7a7b7dc7d97e4dd))
* **ebook:** 增加书架备份与恢复 ([75556b4](https://github.com/airhunter/OnlyTranslate/commit/75556b4149e06f49ff16b7aa9f382629bbd47df2))
* **feedback:** 增加可选联系邮箱 ([c5ae496](https://github.com/airhunter/OnlyTranslate/commit/c5ae496eb24d882fc153255af6c5057413f1cc36))

# [1.7.0](https://github.com/airhunter/OnlyTranslate/compare/v1.6.0...v1.7.0) (2026-08-09)


### Bug Fixes

* **service:** 修复微软免配置翻译链路 ([aed8b23](https://github.com/airhunter/OnlyTranslate/commit/aed8b238864212695790976dadf7639c7c152a2d))


### Features

* **feedback:** 增加可选翻译诊断与私有反馈 ([383bf01](https://github.com/airhunter/OnlyTranslate/commit/383bf011efa479b63a7ccebb7a20af671d11e109))


### Performance Improvements

* **service:** 降低多模型翻译推理与重试延迟 ([9d5b877](https://github.com/airhunter/OnlyTranslate/commit/9d5b8773c31a7cb29fd4ed956f4e70ca0b9d267d))

# [1.6.0](https://github.com/airhunter/OnlyTranslate/compare/v1.5.0...v1.6.0) (2026-08-05)


### Bug Fixes

* **content:** 修复 XDA 讨论区内容漏翻 ([e22e072](https://github.com/airhunter/OnlyTranslate/commit/e22e07208226b2f3618c3583c5b8524c02770b2e))
* **popup:** 修复服务下拉菜单显示不全 ([1696e58](https://github.com/airhunter/OnlyTranslate/commit/1696e588d0a92429e1cdd48da93cadb901410f4a))


### Features

* **ebook:** 优化章节导航与键盘操作 ([cadd554](https://github.com/airhunter/OnlyTranslate/commit/cadd5546c4c7068cb0ec340cac2ed6a28803fb4e))
* **ebook:** 完善阅读模式与整章重译 ([c828433](https://github.com/airhunter/OnlyTranslate/commit/c8284332f662859e5b5d93d819405e2f30189876))
* **feedback:** 添加多语言卸载问卷与匿名统计 ([eb9f5c3](https://github.com/airhunter/OnlyTranslate/commit/eb9f5c3e3ccb0654613a5ca2fe3dd11f3fa78dd3))

# [1.5.0](https://github.com/airhunter/OnlyTranslate/compare/v1.4.0...v1.5.0) (2026-07-29)


### Bug Fixes

* **options:** 动态获取 DeepSeek 可用模型 ([a598ceb](https://github.com/airhunter/OnlyTranslate/commit/a598ceb9d68cc4d7e4786c184e9008abe331b345))
* **options:** 扩展退役 Claude 模型提示 ([0611eaa](https://github.com/airhunter/OnlyTranslate/commit/0611eaac9fcca13e93d0b750ab556fa21f48fdc7))
* **options:** 更新模型预设并迁移退役 Claude 配置 ([ea82cc9](https://github.com/airhunter/OnlyTranslate/commit/ea82cc9eda062840f3d766a999cb362494d8a051))
* **service:** 停止改写自定义 Claude 模型别名 ([b26f535](https://github.com/airhunter/OnlyTranslate/commit/b26f535fffe462e745996dccb4df64009691b8e3))
* **service:** 按模型能力规范化推理参数与缓存策略 ([a5b9bba](https://github.com/airhunter/OnlyTranslate/commit/a5b9bba5ad83dc489cb81effda6d5ef8ae6567c4))
* **service:** 支持带厂商命名空间的模型识别 ([a184db2](https://github.com/airhunter/OnlyTranslate/commit/a184db261027c5e446cf3bb2fd19c4d70654e590))
* **service:** 让 Anthropic 字幕请求遵循 FastMode ([1a8283b](https://github.com/airhunter/OnlyTranslate/commit/1a8283b2c7f9382a14d7291bdcf2f793a1765d5c))
* **ui:** 优化译文点状下划线样式 ([e6c8156](https://github.com/airhunter/OnlyTranslate/commit/e6c81560d13d3a0c8518b392694e8f45ecbda29a))
* **ui:** 修复电子书阅读体验与浮动球挂载 ([d8d65f4](https://github.com/airhunter/OnlyTranslate/commit/d8d65f4954acf1ec9f70c3888e1903afb91247de))
* **video:** 为质量模式增加超时熔断与受限降级 ([896c0d9](https://github.com/airhunter/OnlyTranslate/commit/896c0d9053974638037d5f771bd0f5b9b3b391ee))
* **video:** 完善单条翻译熔断与受限降级 ([7e218cd](https://github.com/airhunter/OnlyTranslate/commit/7e218cd9d0f865e047ec4e28f5c6b3553b7c4f47))


### Features

* **options:** 添加自定义接口预览与模型刷新 ([3bbf160](https://github.com/airhunter/OnlyTranslate/commit/3bbf1605135779475a12f83509137e3af85fe2ba))
* **service:** 支持自定义 OpenAI 与 Anthropic 兼容接口 ([9b0e294](https://github.com/airhunter/OnlyTranslate/commit/9b0e294b0a72bee7426bb349a966927bd6e31d5a))
* **video:** 在字幕按钮提示 FastMode 状态 ([05105a4](https://github.com/airhunter/OnlyTranslate/commit/05105a416a58ae98383b556443bb581350f51f7e))
* **video:** 添加字幕翻译速度优先模式 ([f99ef1a](https://github.com/airhunter/OnlyTranslate/commit/f99ef1abd1e87f1398613afcbaf290b8a5d7eac4))

# [1.4.0](https://github.com/airhunter/OnlyTranslate/compare/v1.3.2...v1.4.0) (2026-07-27)


### Features

* **ui:** 新增官网入口并支持多语言隐私政策 ([7573eb6](https://github.com/airhunter/OnlyTranslate/commit/7573eb61217f991381f2b655fbbc0fb22aa4c591))

## [1.3.2](https://github.com/airhunter/OnlyTranslate/compare/v1.3.1...v1.3.2) (2026-07-27)


### Bug Fixes

* **content:** 修复 Hacker News 正文与评论漏翻 ([13fddc6](https://github.com/airhunter/OnlyTranslate/commit/13fddc6da5fd276cad4bde6f674b887d94572fb1))

## [1.3.1](https://github.com/airhunter/OnlyTranslate/compare/v1.3.0...v1.3.1) (2026-07-25)


### Bug Fixes

* **content:** 修复 Wikipedia 段落翻译排版 ([0065050](https://github.com/airhunter/OnlyTranslate/commit/0065050edb40406925daa54e3743b878792c8c8b))
* **popup:** 调整弹窗尺寸比例 ([1b306ee](https://github.com/airhunter/OnlyTranslate/commit/1b306eec70d62dfa4b1e5da0ca7587a85d2cf4f1))

# [1.3.0](https://github.com/airhunter/OnlyTranslate/compare/v1.2.0...v1.3.0) (2026-07-23)


### Bug Fixes

* **content:** 延后页面 UI 挂载避免悬浮球消失 ([1d366df](https://github.com/airhunter/OnlyTranslate/commit/1d366dfb47cf1e2164b35650e6926253114d6b27))


### Features

* **content:** 增加输入框译文候选与编辑器适配 ([f5bedab](https://github.com/airhunter/OnlyTranslate/commit/f5bedab0fa9f34376b4d826ac992230bb2c860ea))
* **options:** 增加缓存清理入口并更新使用帮助 ([34212ac](https://github.com/airhunter/OnlyTranslate/commit/34212aca434e6fa7acf1e10be68a6ca476d19f45))

# [1.2.0](https://github.com/airhunter/OnlyTranslate/compare/v1.1.1...v1.2.0) (2026-07-21)


### Features

* **ebook:** 新增电子书翻译阅读器 ([5c38307](https://github.com/airhunter/OnlyTranslate/commit/5c3830703813e702b65ec7525205a1cb7e6dcf60))

## [1.1.1](https://github.com/airhunter/OnlyTranslate/compare/v1.1.0...v1.1.1) (2026-07-19)


### Bug Fixes

* **content:** 修复 Reddit 多媒体帖子漏译 ([08758a9](https://github.com/airhunter/OnlyTranslate/commit/08758a9e6bc67e6f54564671f7ebfd775677b138))
* **content:** 修复正文裸文本段落漏译 ([c3af9b0](https://github.com/airhunter/OnlyTranslate/commit/c3af9b023c7fcbeca9bf6c0a303b774a59e8d0ea))
* **options:** 修复未配置服务被设为默认项 ([f1d6bdd](https://github.com/airhunter/OnlyTranslate/commit/f1d6bdd01290ac6795b993ba74405fb93f7a81fa))

# [1.1.0](https://github.com/airhunter/OnlyTranslate/compare/v1.0.0...v1.1.0) (2026-07-15)


### Bug Fixes

* **content:** 修复 MathJax 行内公式段落漏翻 ([473ac4e](https://github.com/airhunter/OnlyTranslate/commit/473ac4e2502dc7cab437f7514baadd1964e0224b))


### Features

* **help:** 增加内置帮助中心与操作说明 ([e2d0d5c](https://github.com/airhunter/OnlyTranslate/commit/e2d0d5c72e77a379405abc526d1709252becf9f8))

# [1.0.0](https://github.com/airhunter/OnlyTranslate/compare/v0.9.1...v1.0.0) (2026-07-13)


### Bug Fixes

* **content:** 修复 Jacob Gold 文章未逐段翻译 ([23fa3e4](https://github.com/airhunter/OnlyTranslate/commit/23fa3e4ec00c9d147f76ddadf0205f2c794d49f4))


### Features

* **service:** 增加按服务配置的思考模式 ([5672ae7](https://github.com/airhunter/OnlyTranslate/commit/5672ae7f6ea8dc7c174e5d95dc53b7f5a505ed9d))
* **video:** 提升字幕翻译可靠性与上下文质量 ([91a5d09](https://github.com/airhunter/OnlyTranslate/commit/91a5d0909d5e456f09a4fafd5f5e74337cb55885))
* **video:** 增加字幕本地缓存 ([bb5f39c](https://github.com/airhunter/OnlyTranslate/commit/bb5f39c89fffb194d65b996eb89c58c8b0a44431))

## [0.9.1](https://github.com/airhunter/OnlyTranslate/compare/v0.9.0...v0.9.1) (2026-07-06)


### Bug Fixes

* **ui:** 优化悬浮球展开入口图标 ([e40f145](https://github.com/airhunter/OnlyTranslate/commit/e40f145e0360a3c3d23047ec7cec9173dee90977))

# [0.9.0](https://github.com/airhunter/OnlyTranslate/compare/v0.8.0...v0.9.0) (2026-07-05)


### Bug Fixes

* **content:** 修复 Substack 评论与转发翻译 ([e8e0810](https://github.com/airhunter/OnlyTranslate/commit/e8e08105e371e049182eab83226f2ed316e3cf7f))


### Features

* **ui:** 优化悬浮球主动作与工具条入口 ([dc63f0a](https://github.com/airhunter/OnlyTranslate/commit/dc63f0aa36960e50f7db44aca3690a09f8a448b5))

# [0.8.0](https://github.com/airhunter/OnlyTranslate/compare/v0.7.0...v0.8.0) (2026-07-03)


### Bug Fixes

* **content:** 优先调度可视区翻译 ([e7e454b](https://github.com/airhunter/OnlyTranslate/commit/e7e454b1b77bd33d52d2d0b74b87e21c24991b7e))
* **content:** 修复 Springer Nature 文章标题和摘要翻译 ([cba4729](https://github.com/airhunter/OnlyTranslate/commit/cba472944c1e27a946e67e2f412c923b7bf56cf5))
* **content:** 修复动作控件污染容器导致正文漏翻 ([970bbbe](https://github.com/airhunter/OnlyTranslate/commit/970bbbe315692e1ce57fb4c6a53f6bcef90aee40))
* **content:** 修复图文混排与 ynet 标题漏翻 ([0f0d859](https://github.com/airhunter/OnlyTranslate/commit/0f0d85947669eeed801f2ecfc58a64c896ac9be8))
* **content:** 恢复前导阅读兄弟区域 ([98fb598](https://github.com/airhunter/OnlyTranslate/commit/98fb598ef0640ec28e66796b4683353f651aa8aa))
* **content:** 恢复批量翻译首屏优先 ([eaf34a3](https://github.com/airhunter/OnlyTranslate/commit/eaf34a3bf89f9f0a8c0d0041e9ab47929bcb10dc))
* **content:** 恢复非可视区后台翻译 ([863e397](https://github.com/airhunter/OnlyTranslate/commit/863e397dc991dd475863661278dfe4e351d4cdd9))
* **content:** 提升后台翻译并发 ([add77c6](https://github.com/airhunter/OnlyTranslate/commit/add77c63725230eda3436f50cb47d6e63079adab))
* **content:** 翻译 Devin 更新日志段落正文 ([9ff5a88](https://github.com/airhunter/OnlyTranslate/commit/9ff5a88327f9a1c350ec27bac9d4f14953a61742))
* **content:** 跳过 Devin 更新日志元信息 ([3029c2f](https://github.com/airhunter/OnlyTranslate/commit/3029c2f5674c64e584e2855175bdbc3ac7198bd7))
* **service:** 修复批量翻译配置与消息类型 ([d9ce92e](https://github.com/airhunter/OnlyTranslate/commit/d9ce92e2c1b1bcd5e9a643774661b81500ae89a8))
* **service:** 校验批量翻译占位符 ([f13664f](https://github.com/airhunter/OnlyTranslate/commit/f13664f9de8763910ebd82493e95f18d2f7ae10e))


### Features

* **service:** 支持网页批量翻译队列 ([680ab1e](https://github.com/airhunter/OnlyTranslate/commit/680ab1eaecc60b9279e0d33ac46705a11b8a4f7a))


### Performance Improvements

* **content:** 修复长文档整页翻译卡死与正文漏翻 ([a293781](https://github.com/airhunter/OnlyTranslate/commit/a293781efe09da0bd2bfdb03f609dec62e4df787))

# [0.7.0](https://github.com/airhunter/OnlyTranslate/compare/v0.6.0...v0.7.0) (2026-06-28)


### Bug Fixes

* **content:** 保留嵌套目录列表目标 ([1a9c19f](https://github.com/airhunter/OnlyTranslate/commit/1a9c19f06669d3fda975eb97042c71392c479802))
* **content:** 修复 Hugging Face 博客识文目标 ([c9de3e0](https://github.com/airhunter/OnlyTranslate/commit/c9de3e0e904333da97a8e416e878148df13b08c6))
* **content:** 支持旧式 font 文本流分段 ([e948df4](https://github.com/airhunter/OnlyTranslate/commit/e948df49ab9d783701f7e7b407bbe185874a179f))
* **content:** 通用化双语插入布局 ([1649ee9](https://github.com/airhunter/OnlyTranslate/commit/1649ee9a9a22a7fdbdd371b0845130458c3b8332))
* **ui:** 同步页面翻译状态到浮动工具栏 ([d6b2c0a](https://github.com/airhunter/OnlyTranslate/commit/d6b2c0a5b904b5b417721f607598f3c1695e900d))


### Features

* **content:** 支持站点级 keepSelector ([d783a30](https://github.com/airhunter/OnlyTranslate/commit/d783a30581c8457cc4ecf8fa09cd599e666c70bc))

# [0.6.0](https://github.com/airhunter/OnlyTranslate/compare/v0.5.7...v0.6.0) (2026-06-23)


### Bug Fixes

* **content:** 修复图片标注自动翻译闪退 ([362cc80](https://github.com/airhunter/OnlyTranslate/commit/362cc80ca9cf4990c3a76ed653e4070e005e01c5))
* **ui:** 修正页面翻译快捷键文案 ([599f0c3](https://github.com/airhunter/OnlyTranslate/commit/599f0c3138edfd8b33329c71f622a3db6c9d66e0))
* **ui:** 收敛浮动工具条配置更新边界 ([f31e9da](https://github.com/airhunter/OnlyTranslate/commit/f31e9da9db050a595be4f5cbde5cf4d46ba1f7bc))


### Features

* **ui:** 实现页面内分离胶囊工具条 ([4f5230d](https://github.com/airhunter/OnlyTranslate/commit/4f5230d53259097498781688c1ee6fb7eb15b570))

## [0.5.7](https://github.com/airhunter/OnlyTranslate/compare/v0.5.6...v0.5.7) (2026-06-18)


### Bug Fixes

* **content:** 修复 Astro 推文嵌入识文命中 ([e83c287](https://github.com/airhunter/OnlyTranslate/commit/e83c287ca464d929c209144daaf94f6c796639ba))
* **content:** 修复嵌套块直接文本翻译目标 ([58a1b6f](https://github.com/airhunter/OnlyTranslate/commit/58a1b6f91fb1beaeddb008ddf4101f5fe4a69bb0))

## [0.5.6](https://github.com/airhunter/OnlyTranslate/compare/v0.5.5...v0.5.6) (2026-06-15)


### Bug Fixes

* **content:** 保留带分享按钮的文章标题 ([078cf5e](https://github.com/airhunter/OnlyTranslate/commit/078cf5e7fa4f3408440ffa7e2254633dc4ca4370))
* **content:** 保留含推广词的正文段落 ([1dc4c25](https://github.com/airhunter/OnlyTranslate/commit/1dc4c251b5ca1beb465f9c0cbb8689532b9069ed))
* **content:** 避免噪声词误杀正文 ([510ff36](https://github.com/airhunter/OnlyTranslate/commit/510ff36634f1d0d2fc2fb1e88386fee456f4287e))
* **content:** 识别内联块级正文段落 ([42401d9](https://github.com/airhunter/OnlyTranslate/commit/42401d9ebd4d4c0456acc4c2e5fddfc87917e97b))
* **content:** 识别内联样式正文段落 ([508b708](https://github.com/airhunter/OnlyTranslate/commit/508b708bbad4806060fed36b78e06c904463576d))
* **content:** 统一正文识别与噪声裁决 ([abab93c](https://github.com/airhunter/OnlyTranslate/commit/abab93c5aacbabf0388553737a83e3d8a13d4b92))
* **content:** 修复本地模型异常输出与正文漏译 ([62a3e66](https://github.com/airhunter/OnlyTranslate/commit/62a3e6642f29a9c70197f2a4e8b57431c83fdf9e))

## [0.5.5](https://github.com/airhunter/OnlyTranslate/compare/v0.5.4...v0.5.5) (2026-06-01)


### Bug Fixes

* **content:** 保持嵌套目标去重语义 ([8f89ba2](https://github.com/airhunter/OnlyTranslate/commit/8f89ba22005bf63ed79f4e8817f17e9bf3390e95))
* **content:** 修复 Ziggit 帖子回复漏翻 ([19c6382](https://github.com/airhunter/OnlyTranslate/commit/19c63829d201ac29e4c98424950446ad7fe76526))
* **content:** 避免 GitHub 链接被通用社交过滤误伤 ([b13f04c](https://github.com/airhunter/OnlyTranslate/commit/b13f04c84dee8d897dafd3b84a435e1be40e046e))
* **options:** 修复设置页标题占位符 ([a359b50](https://github.com/airhunter/OnlyTranslate/commit/a359b5017d49527daf111f8a7708c582e36e419f))


### Performance Improvements

* **content:** 收紧用户名识别并优化节点过滤 ([eacc715](https://github.com/airhunter/OnlyTranslate/commit/eacc71582de22479d5b516df0f78aae253ac876d))

## [0.5.4](https://github.com/airhunter/OnlyTranslate/compare/v0.5.3...v0.5.4) (2026-05-30)


### Bug Fixes

* **content:** 收窄热门内容过滤误判 ([3e0e4e5](https://github.com/airhunter/OnlyTranslate/commit/3e0e4e55760de364164b4cf493d57ee50c14d03c))
* **content:** 修复 Real Python 正文目标漏译 ([c313451](https://github.com/airhunter/OnlyTranslate/commit/c313451595d22737631358bf3dac6aab57c09e64))
* **content:** 修复多站点正文目标漏译 ([1ba481b](https://github.com/airhunter/OnlyTranslate/commit/1ba481b5bf30eb72abe3bf21beb4fa1a119e1462))


### Performance Improvements

* **content:** 优化 Heavy 页面识文性能 ([42932e2](https://github.com/airhunter/OnlyTranslate/commit/42932e299f084d37cda7d498036a9904a40eea0f))

## [0.5.3](https://github.com/airhunter/OnlyTranslate/compare/v0.5.2...v0.5.3) (2026-05-26)


### Bug Fixes

* **content:** 修复站点正文翻译目标识别 ([2684e47](https://github.com/airhunter/OnlyTranslate/commit/2684e47465d22e6d7a20528dadb454bfad4dd1e9))

## [0.5.2](https://github.com/airhunter/OnlyTranslate/compare/v0.5.1...v0.5.2) (2026-05-26)


### Bug Fixes

* **content:** 优化页面正文翻译目标识别 ([a0be666](https://github.com/airhunter/OnlyTranslate/commit/a0be666009919adaddfda8fdb1e8d3577b981d4c))

## [0.5.1](https://github.com/airhunter/OnlyTranslate/compare/v0.5.0...v0.5.1) (2026-05-22)


### Features

* **release:** 支持更新说明多语言 ([6a87123](https://github.com/airhunter/OnlyTranslate/commit/6a871234d4dc93f9076fa891a7442658ff660924))

# [0.5.0](https://github.com/airhunter/OnlyTranslate/compare/v0.4.0...v0.5.0) (2026-05-22)


### Bug Fixes

* **content:** 修复 CNN 标题误判广告 ([b4aece5](https://github.com/airhunter/OnlyTranslate/commit/b4aece5442b7b01f1131bceb6480eb2919788e2c))
* **github:** 修复搜索页翻译目标定位 ([568e31b](https://github.com/airhunter/OnlyTranslate/commit/568e31b7b8fb497f7ee77dbfb4138040b243597a))


### Features

* **content:** 引入翻译目标决策层 ([dd4a69a](https://github.com/airhunter/OnlyTranslate/commit/dd4a69a4946986735818eef004abc6687a5d0bcf))
* **ui:** 支持界面国际化 ([10d1d47](https://github.com/airhunter/OnlyTranslate/commit/10d1d470802092e3523237df4e435a758141b2c0))

# [0.4.0](https://github.com/airhunter/OnlyTranslate/compare/v0.3.1...v0.4.0) (2026-05-19)


### Bug Fixes

* **content:** 修复列表与社交链接翻译目标 ([e9f9b77](https://github.com/airhunter/OnlyTranslate/commit/e9f9b778e39280d21107c6f2b6fdf62056712ddf))
* **content:** 修复可展开内容卡片识别 ([f74dc6f](https://github.com/airhunter/OnlyTranslate/commit/f74dc6fc851d6aebf6cbb26c09cb902e41944446))
* **content:** 修复折叠卡片译文显示 ([686fda5](https://github.com/airhunter/OnlyTranslate/commit/686fda53addc3ad54e1c1ee11c5a6f2d40d7c2c6))
* **content:** 修复站点卡片标题识别 ([6ad2896](https://github.com/airhunter/OnlyTranslate/commit/6ad28968883ba26863dca3d0635e46e1a7b4805d))
* **content:** 修复配置检查提示乱码 ([e9aac6c](https://github.com/airhunter/OnlyTranslate/commit/e9aac6c1d261cc9f20c52886555a20cf071be508))


### Features

* **content:** 增强识文内容单元识别 ([241b6fd](https://github.com/airhunter/OnlyTranslate/commit/241b6fd33b7505a9e2da67db16c8fb76a13a4722))

## [0.3.1](https://github.com/airhunter/OnlyTranslate/compare/v0.3.0...v0.3.1) (2026-05-05)


### Bug Fixes

* **content:** 优化文章标题识别范围 ([46e320b](https://github.com/airhunter/OnlyTranslate/commit/46e320ba183d9815e9ef31f615d0bd3fb27dced1))
* **content:** 优化智能过滤兜底与 Reddit 正文识别 ([7052612](https://github.com/airhunter/OnlyTranslate/commit/7052612af95d4bc165e3c9d78e1ec8f40002c56d))
* **content:** 优化识文动态内容与站点适配 ([ea0f42f](https://github.com/airhunter/OnlyTranslate/commit/ea0f42f22d14571a6dfc9a472733ed8197aeb0e9))
* **content:** 避免脚本源码被误翻译 ([f6ab31e](https://github.com/airhunter/OnlyTranslate/commit/f6ab31e1d02551e94d280a429a147b5a73e58c21))

# [0.3.0](https://github.com/airhunter/OnlyTranslate/compare/v0.2.0...v0.3.0) (2026-05-04)


### Bug Fixes

* **ui:** 修复更新说明卡片定位与滚动问题 ([07efd7e](https://github.com/airhunter/OnlyTranslate/commit/07efd7e87537cb3e181005ee2ffa46e0fbd09d7b))


### Features

* **compat:** 拆分 GitHub smart/full 兼容层，统一跳过 About 侧边栏 ([df538b6](https://github.com/airhunter/OnlyTranslate/commit/df538b6df270f1bc192e5a7c7ffd68215b29c06a))
* **content:** 优化智能正文翻译过滤 ([efacdbb](https://github.com/airhunter/OnlyTranslate/commit/efacdbb55235ef61aba80b36e355b72967867943))
* **content:** 跳过交互式 ARIA role 元素的翻译 ([4df0f8a](https://github.com/airhunter/OnlyTranslate/commit/4df0f8a2c1c10eeb0a9f684d86e541df3a6a57b7))
* **options:** 支持刷新厂商模型列表 ([b7a1f4a](https://github.com/airhunter/OnlyTranslate/commit/b7a1f4ae39ab745f3aac72207f7034ead7f3ff44))
* **options:** 新增关于只译页面 ([2db8f4f](https://github.com/airhunter/OnlyTranslate/commit/2db8f4f1346880405738006ba73e54ed0b552786))
* **popup:** 翻译范围改为识文/全页分段控件 ([3842e31](https://github.com/airhunter/OnlyTranslate/commit/3842e31b32623435a09706669a592c4d094594f6))

# [0.2.0](https://github.com/airhunter/OnlyTranslate/compare/v0.1.0...v0.2.0) (2026-05-02)


### Bug Fixes

* **content:** 避免双语译文重复翻译 ([5b42dd2](https://github.com/airhunter/OnlyTranslate/commit/5b42dd24f9e2f6b65bda3d8324a4333e6e88a0a2))
* **content:** 避免空原文触发无关翻译 ([6465525](https://github.com/airhunter/OnlyTranslate/commit/64655254fe0bbcd06c3adc8f50527fdb379271e8))
* **ui:** 清理商店版运行时体验 ([8f58167](https://github.com/airhunter/OnlyTranslate/commit/8f5816746e80f7013ab31ea1b606678c23681e45))


### Features

* **options:** 支持默认目标语言双向互译 ([f82b651](https://github.com/airhunter/OnlyTranslate/commit/f82b6511b81d9a791563d3a74da290e5ee23fb1a))
