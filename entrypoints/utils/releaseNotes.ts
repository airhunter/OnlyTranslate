import { storage } from '@wxt-dev/storage';

export type ReleaseNoteLocale = 'zh-CN' | 'en-US' | 'zh-TW' | 'ja-JP';

export interface LocalizedReleaseNote {
  title: string;
  items: string[];
}

export interface ReleaseNote {
  version: string;
  notes: Partial<Record<ReleaseNoteLocale, LocalizedReleaseNote>>;
}

export interface ResolvedReleaseNote extends LocalizedReleaseNote {
  version: string;
  locale: ReleaseNoteLocale;
}

export const RELEASE_NOTES_SEEN_VERSION_KEY = 'local:lastSeenReleaseNotesVersion';
export const RELEASE_NOTES_INIT_KEY = 'local:releaseNotesInitialized';
export const releaseNoteLocales: ReleaseNoteLocale[] = ['zh-CN', 'en-US', 'zh-TW', 'ja-JP'];

const releaseNoteFallbackLocale: ReleaseNoteLocale = 'zh-CN';

export const releaseNotes: ReleaseNote[] = [
  {
    version: '1.18.0',
    notes: {
      'zh-CN': {
        title: '只译 1.18：阅读器提前翻译与新模型支持',
        items: [
          'PDF 和 EPUB 阅读器支持提前翻译后面的内容、收起侧栏，以及调整段间距和页面宽度。提前翻译默认开启，使用付费服务时会提前消耗额度，可在阅读设置中关闭。',
          '翻译服务厂商限流时，网页、PDF、EPUB 和视频字幕会暂停翻译，并可选择继续或更换服务；阅读器翻译失败、内容被厂商审核拒绝时，也会说明原因。',
          '新增视频字幕快捷键（默认 Alt+V），可随时关闭或重新开启双语字幕；翻译目标语言新增越南语。',
          '适配 GPT-6、Claude 5.5 / 5.6、Gemini 3.8 Flash 和 Gemini 4 等新模型，并修复 Gemini 和 MiniMax 测试连接提示「未找到服务地址」的问题。',
          '修复表格中部分单元格漏翻，以及 GitHub 部分页面悬停翻译不生效的问题。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.18: Translate Ahead in Readers and New Model Support',
        items: [
          'The PDF and EPUB readers can now translate upcoming content in advance, hide the sidebar, and adjust paragraph spacing and page width. Translating ahead is on by default and uses paid-service quota in advance; you can turn it off in Reading settings.',
          'When a translation provider limits requests, webpages, PDFs, EPUBs, and video subtitles now pause and let you continue or switch services. Reader failures and content rejected by a provider’s moderation now show the reason.',
          'Added a video subtitle shortcut (Alt+V by default) to turn bilingual subtitles off or back on, and added Vietnamese as a target language.',
          'Added support for newer models including GPT-6, Claude 5.5 / 5.6, Gemini 3.8 Flash, and Gemini 4, and fixed the missing service address error when testing Gemini and MiniMax connections.',
          'Fixed table cells that were left untranslated and hover translation not working on some GitHub pages.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.18：閱讀器提前翻譯與新模型支援',
        items: [
          'PDF 與 EPUB 閱讀器支援提前翻譯後面的內容、收合側欄，以及調整段落間距和頁面寬度。提前翻譯預設開啟，使用付費服務時會提前消耗額度，可在閱讀設定中關閉。',
          '翻譯服務廠商限流時，網頁、PDF、EPUB 和影片字幕會暫停翻譯，並可選擇繼續或更換服務；閱讀器翻譯失敗、內容被廠商審核拒絕時，也會說明原因。',
          '新增影片字幕快捷鍵（預設 Alt+V），可隨時關閉或重新開啟雙語字幕；翻譯目標語言新增越南語。',
          '支援 GPT-6、Claude 5.5 / 5.6、Gemini 3.8 Flash 和 Gemini 4 等新模型，並修正 Gemini 和 MiniMax 測試連線提示找不到服務位址的問題。',
          '修正表格中部分儲存格漏譯，以及 GitHub 部分頁面懸停翻譯無效的問題。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.18：リーダーの先読み翻訳と新モデル対応',
        items: [
          'PDF・EPUB リーダーで、続きの内容の先読み翻訳、サイドバーの非表示、段落の間隔とページ幅の調整ができるようになりました。先読み翻訳は既定でオンです。有料サービスでは利用枠を先に消費しますが、表示設定でオフにできます。',
          '翻訳サービス側で利用制限がかかると、ウェブページ・PDF・EPUB・動画字幕の翻訳を一時停止し、続行するかサービスを変更するかを選べます。リーダーでの翻訳失敗時や、サービス側の審査で内容が拒否された場合も理由を表示します。',
          'バイリンガル字幕のオン・オフを切り替える動画字幕ショートカット（既定は Alt+V）と、翻訳先言語としてベトナム語を追加しました。',
          'GPT-6、Claude 5.5 / 5.6、Gemini 3.8 Flash、Gemini 4 などの新しいモデルに対応し、Gemini と MiniMax の接続テストでサービスのアドレスが見つからないと表示される問題を修正しました。',
          '表の一部のセルが翻訳されない問題と、GitHub の一部のページでホバー翻訳が動作しない問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '1.17.0',
    notes: {
      'zh-CN': {
        title: '只译 1.17：简繁互译开关与字幕时间轴优化',
        items: [
          '新增「简繁互译」开关（默认关闭）：关闭时简繁中文视为同语种，目标为中文时自动跳过中文内容；开启后可在网页、划词、PDF 和视频字幕中互译简繁中文。',
          '改进视频字幕批译显示方式：保留相邻字幕的上下文翻译质量，同时按各自原时间轴逐条显示，避免后续台词提前出现。',
          '改进社交平台弹窗内帖子与评论的正文识别，避免提示无可翻译内容，并减少个人主页链接中的作者名误翻。',
          '修复带订阅按钮的文章头部、特定锚点小标题漏译，以及部分博客标题区译文与原文重叠的问题。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.17: Chinese Script Toggle and Subtitle Timing',
        items: [
          'Added the “Translate between Simplified and Traditional Chinese” setting (off by default): Chinese text is skipped when the target is Chinese, or translated between scripts across webpages, selection, PDFs, and video subtitles when enabled.',
          'Improved batched video subtitle display to keep surrounding context during translation while showing each caption at its original timestamp instead of revealing upcoming lines early.',
          'Improved content detection for posts and comments inside social-media dialogs so they no longer report no translatable text, and reduced unwanted translation of profile-link author names.',
          'Fixed missed article headers near subscribe buttons, missed subheadings with anchor IDs, and overlapping translated titles on affected blog headers.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.17：簡繁互譯開關與字幕時間軸最佳化',
        items: [
          '新增「簡繁互譯」開關（預設關閉）：關閉時簡繁中文視為同語種，目標為中文時自動略過中文內容；開啟後可在網頁、選取文字、PDF 與影片字幕中互譯簡繁中文。',
          '改善影片字幕批次翻譯的顯示方式：保留相鄰字幕的上下文翻譯品質，同時依各自原時間軸逐條顯示，避免後續台詞提前出現。',
          '改善社群平台彈窗內貼文與留言的正文辨識，避免提示找不到可翻譯內容，並減少個人主頁連結中的作者名誤譯。',
          '修正帶有訂閱按鈕的文章標頭、特定錨點小標題漏譯，以及部分部落格標題區譯文與原文重疊的問題。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.17：簡体字・繁体字設定と字幕タイミングの改善',
        items: [
          '「簡体字・繁体字の相互翻訳」設定（既定オフ）を追加しました。オフ時は中国語を同一言語としてスキップし、オンにするとウェブページ・選択翻訳・PDF・動画字幕で相互翻訳できます。',
          '動画字幕の一括翻訳で前後の文脈を保ちつつ、各字幕を元のタイムスタンプどおりに表示し、次のせりふが早く出ないように改善しました。',
          'SNS のダイアログ内にある投稿やコメントの本文検出を改善し、翻訳対象なしと表示される問題とプロフィールリンクの投稿者名の誤訳を減らしました。',
          '購読ボタン付近の記事見出しやアンカー ID 付き小見出しの訳漏れ、一部ブログの見出しで訳文と原文が重なる問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '1.16.1',
    notes: {
      'zh-CN': {
        title: '只译 1.16.1：修复字幕重复翻译与网页译文闪烁',
        items: [
          '修复视频字幕自动翻译后，再翻译网页会出现两套字幕的问题。',
          '修复部分网页的标题漏译问题，即使页面没有一级标题，也能识别与浏览器标签页标题一致的二级标题。',
          '修复部分网站的动画导致网页译文闪烁的问题。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.16.1: Duplicate Captions and Flickering Text Fixes',
        items: [
          'Fixed duplicate captions appearing when you translate a page after its video captions have been translated automatically.',
          'Fixed missed headings on some pages. When a page has no visible top-level heading, a second-level heading that matches the browser tab title can now be translated.',
          'Fixed translated text flickering because of page animations on some sites.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.16.1：修正字幕重複翻譯與網頁譯文閃爍',
        items: [
          '修正影片字幕自動翻譯後，再翻譯網頁會出現兩組字幕的問題。',
          '修正部分網頁的標題漏譯問題，即使頁面沒有可見的一級標題，也能辨識與瀏覽器分頁標題一致的二級標題。',
          '修正部分網站的動畫導致網頁譯文閃爍的問題。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.16.1：字幕の二重表示と訳文のちらつきを修正',
        items: [
          '動画の字幕が自動翻訳された後にウェブページを翻訳すると、字幕が二重に表示される問題を修正しました。',
          '一部のページで見出しが翻訳されない問題を修正しました。最上位の見出しが表示されていない場合も、ブラウザーのタブ名と一致する第2レベルの見出しを翻訳できます。',
          '一部のサイトでページのアニメーションにより訳文がちらつく問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '1.16.0',
    notes: {
      'zh-CN': {
        title: '只译 1.16：Reddit 视频字幕与网页翻译改进',
        items: [
          '支持翻译 Reddit 原生视频的可用字幕，可在原帖查看双语字幕。',
          '改进文章和讨论页的正文识别，补齐 MDN 方法说明、Teapaw 公告等漏译内容。',
          '优化 Hacker News 评论的双语排版，保留段落、引用、编号和行内代码。',
          '悬浮球会显示翻译进度、未找到可翻译内容或翻译失败等状态，并修复了设置按钮在部分网页上变形的问题。',
          '网页关闭整页自动翻译时，仍可在当前页面手动发起翻译。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.16: Reddit Captions and Better Page Translation',
        items: [
          'Translate available captions on native Reddit videos and view bilingual subtitles within the original post.',
          'Improved text detection on articles and discussion pages, covering previously missed content such as MDN method descriptions and Teapaw announcements.',
          'Improved bilingual formatting for Hacker News comments, preserving paragraphs, quotes, numbering, and inline code.',
          'The floating button now shows when translation is in progress, finds no content, or fails. Its settings button also keeps its shape on affected sites.',
          'You can manually translate the current page when it opts out of automatic translation.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.16：Reddit 影片字幕與網頁翻譯改善',
        items: [
          '支援翻譯 Reddit 原生影片的可用字幕，可在原貼文查看雙語字幕。',
          '改善文章與討論頁的正文辨識，補上 MDN 方法說明、Teapaw 公告等漏譯內容。',
          '改善 Hacker News 留言的雙語排版，保留段落、引用、編號與行內程式碼。',
          '懸浮球會顯示翻譯進度、找不到可翻譯內容或翻譯失敗等狀態，並修正設定按鈕在部分網頁上變形的問題。',
          '網頁停用整頁自動翻譯時，仍可在目前頁面手動啟動翻譯。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.16：Reddit 動画の字幕翻訳とウェブページ翻訳の改善',
        items: [
          'Reddit に直接投稿された動画の字幕を翻訳し、元の投稿内で対訳字幕を表示できるようになりました。',
          '記事やディスカッションページの本文検出を改善し、MDN のメソッド説明や Teapaw のお知らせなど、翻訳から漏れていた内容に対応しました。',
          'Hacker News のコメントの対訳表示を改善し、段落、引用、番号、インラインコードを保持します。',
          'フローティングボタンに翻訳中、翻訳対象なし、翻訳失敗などの状態を表示します。一部のサイトで設定ボタンの形が崩れる問題も修正しました。',
          'ページが自動翻訳を無効にしていても、そのページの翻訳を手動で開始できます。'
        ]
      }
    }
  },
  {
    version: '1.15.0',
    notes: {
      'zh-CN': {
        title: '只译 1.15：站内播放 YouTube 与视频字幕翻译',
        items: [
          '在 X 和 Threads 的 YouTube 卡片旁点击「站内播放并翻译」，即可留在原帖播放视频并查看双语字幕。',
          '新增 X 和 Teapaw 原生视频字幕翻译，有可用字幕时可自动获取并翻译。',
          '修复 Alt+T 快捷键偶尔不触发，以及长按时反复切换翻译的问题。',
          '识文模式现在可以翻译部分页面中主标题旁原本漏掉的介绍段落。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.15: In-Page YouTube Playback and Subtitle Translation',
        items: [
          'Select “Play and translate here” beside a YouTube card on X or Threads to watch the video and view bilingual subtitles without leaving the post.',
          'Added automatic translation for available captions on native X and Teapaw videos.',
          'Fixed Alt+T sometimes failing to trigger or repeatedly toggling translation when held down.',
          'Smart translation now includes introductory paragraphs it previously missed beside the main heading on some pages.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.15：站內播放 YouTube 與影片字幕翻譯',
        items: [
          '在 X 和 Threads 的 YouTube 卡片旁點選「站內播放並翻譯」，即可留在原貼文播放影片並查看雙語字幕。',
          '新增 X 和 Teapaw 原生影片字幕翻譯，有可用字幕時可自動取得並翻譯。',
          '修正 Alt+T 快速鍵偶爾無法觸發，以及長按時反覆切換翻譯的問題。',
          '智慧翻譯現在可以翻譯部分頁面主標題旁原本漏掉的介紹段落。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.15：ページ内での YouTube 再生と動画字幕の翻訳',
        items: [
          'X や Threads の YouTube カードの横にある「ページ内で再生して翻訳」を選ぶと、投稿を離れずに動画を再生し、対訳字幕を表示できます。',
          'X と Teapaw に直接投稿された動画に字幕がある場合、自動で取得して翻訳できるようになりました。',
          'Alt+T が反応しないことがある問題と、長押しで翻訳が繰り返し切り替わる問題を修正しました。',
          'スマート翻訳で、一部のページのメイン見出しに添えられた紹介文が翻訳されない問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '1.14.0',
    notes: {
      'zh-CN': {
        title: '只译 1.14：全页翻译升级与社交网站适配',
        items: [
          '扩大全页翻译对导航、菜单和按钮等可见文字的覆盖，改善双语排版及仅译文模式下的链接和按钮交互。',
          '优化 X、Threads 帖子与回复的正文识别，减少作者和界面误翻；识文译文保留链接跳转及 @提及、标签的显示样式。',
          '修复部分商品页说明位于购买表单内时漏译的问题，识文模式可补选明确标记的商品标题和描述。',
          '优化服务选择面板，采用双列布局、调整服务分组，并保留管理服务快捷入口。',
          '新用户划词朗读默认使用 Edge 在线语音，改善音色匹配并明确提示播放失败；已有用户保留原设置。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.14: Full Page Translation and Social Site Improvements',
        items: [
          'Expanded Full Page translation to cover more visible navigation, menus and buttons, with improved bilingual layouts and working links and buttons in translation-only mode.',
          'Improved post and reply detection on X and Threads, reducing unwanted author and interface translations. Smart translations preserve clickable links and the appearance of @mentions and hashtags.',
          'Fixed missed product descriptions inside purchase forms. Smart translation now recovers explicitly marked product titles and descriptions.',
          'Improved the service picker with a two-column layout, clearer service groups and a shortcut to manage services.',
          'Selected-text read-aloud now defaults to Edge online voices for new users, with better voice matching and explicit playback errors. Existing users keep their saved settings.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.14：全頁翻譯升級與社群網站適配',
        items: [
          '擴大全頁翻譯對導覽、選單和按鈕等可見文字的涵蓋範圍，改善雙語排版及僅譯文模式下的連結和按鈕互動。',
          '改善 X、Threads 貼文與回覆的正文辨識，減少作者和介面誤譯；智慧翻譯的譯文保留連結跳轉及 @提及、標籤的顯示樣式。',
          '修復部分商品頁說明位於購買表單內時漏譯的問題，智慧翻譯可補選明確標記的商品標題和描述。',
          '改善服務選擇面板，採用雙欄版面、調整服務分組，並保留管理服務捷徑。',
          '新使用者的選取文字朗讀預設使用 Edge 線上語音，改善音色比對並明確提示播放失敗；既有使用者保留原設定。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.14：ページ全体翻訳と SNS サイトへの対応を改善',
        items: [
          'ページ全体翻訳でナビゲーション、メニュー、ボタンなどの表示テキストをより広く翻訳し、対訳レイアウトと訳文のみ表示でのリンクやボタンの操作を改善しました。',
          'X と Threads の投稿・返信本文の検出を改善し、投稿者名や画面操作部分の不要な翻訳を削減しました。スマート翻訳ではリンクの移動先と @メンション、ハッシュタグの表示スタイルを保持します。',
          '購入フォーム内の商品説明が翻訳されない問題を修正しました。スマート翻訳で明示的にマークされた商品名と説明を検出します。',
          '翻訳サービスの選択画面を 2 列にし、サービスの分類と管理画面へのショートカットを改善しました。',
          '新規ユーザーの選択テキスト読み上げは Edge オンライン音声が既定になりました。音声の照合を改善し、再生失敗を明示します。既存ユーザーの保存済み設定は維持します。'
        ]
      }
    }
  },
  {
    version: '1.13.0',
    notes: {
      'zh-CN': {
        title: '只译 1.13：PDF 目录导航与接口兼容改进',
        items: [
          '支持读取 PDF 内嵌目录与书签，展开多级目录并跳转到页面中的对应位置。',
          '统一 PDF 目录与页面侧栏宽度，放大页面缩略图并提升清晰度。',
          '改善 Custom Provider 中 OpenAI 兼容服务对 B 站 Index-Translate 接口的兼容性，无需额外开关。',
          '修复猎聘页面超长职位描述在识文模式下漏译的问题。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.13: PDF Bookmark Navigation and API Compatibility',
        items: [
          'Added navigation for embedded PDF outlines and bookmarks, including nested entries and jumps to locations within a page.',
          'Kept the PDF Contents and Pages sidebars at the same width, with larger and sharper page thumbnails.',
          'Improved compatibility with the Bilibili Index-Translate API for OpenAI-compatible Custom Providers, without adding a settings toggle.',
          'Fixed long job descriptions being missed by Smart translation on Liepin.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.13：PDF 目錄導覽與介面相容性改善',
        items: [
          '支援讀取 PDF 內嵌目錄與書籤，展開多層目錄並跳至頁面中的對應位置。',
          '統一 PDF 目錄與頁面側欄寬度，放大頁面縮圖並提升清晰度。',
          '改善 Custom Provider 中 OpenAI 相容服務對 B 站 Index-Translate 介面的相容性，無需額外開關。',
          '修復獵聘頁面超長職位描述在智慧翻譯模式下漏譯的問題。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.13：PDF の目次ナビゲーションと API 互換性を改善',
        items: [
          'PDF に埋め込まれた目次とブックマークに対応し、階層を展開してページ内の該当位置へ移動できるようになりました。',
          'PDF の目次とページ一覧のサイドバー幅を統一し、ページサムネイルを大きく鮮明に表示するようにしました。',
          'OpenAI 互換の Custom Provider で Bilibili Index-Translate API との互換性を改善しました。追加の設定スイッチは不要です。',
          'Liepin の長い求人説明がスマート翻訳の対象から漏れる問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '1.12.0',
    notes: {
      'zh-CN': {
        title: '只译 1.12：更多目标语言与翻译修复',
        items: [
          '新增繁體中文、西班牙语、德语、葡萄牙语和意大利语作为目标语言。',
          '修复 Firefox 阅读 EPUB 时部分章节正文空白的问题。',
          '修复 Google AI 模式回答漏译和双语混排的问题，译文会另起一行。',
          '改进 Quora、简短讨论页及语义标题页面的智能识文覆盖。',
          '提交私下反馈时，按实际附带的内容请求相应的数据收集权限。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.12: More Target Languages and Translation Fixes',
        items: [
          'Added Traditional Chinese, Spanish, German, Portuguese, and Italian as target languages.',
          'Fixed blank chapter content in some EPUB books on Firefox.',
          'Fixed missed text and mixed inline translations in Google AI Mode answers; translations now start on a separate line.',
          'Improved Smart translation coverage on Quora, short discussion pages, and pages with semantic headings.',
          'Private feedback now requests data collection permissions according to the details you choose to include.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.12：更多目標語言與翻譯修復',
        items: [
          '新增繁體中文、西班牙語、德語、葡萄牙語和義大利語作為目標語言。',
          '修復 Firefox 閱讀 EPUB 時部分章節正文空白的問題。',
          '修復 Google AI 模式回答漏譯與雙語混排的問題，譯文會另起一行。',
          '改善 Quora、簡短討論頁及語意標題頁面的智慧識文涵蓋範圍。',
          '提交私下回饋時，會依實際附帶的內容請求相應的資料蒐集權限。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.12：翻訳先言語を追加し、翻訳の問題を修正',
        items: [
          '翻訳先言語に繁体字中国語、スペイン語、ドイツ語、ポルトガル語、イタリア語を追加しました。',
          'Firefox で一部の EPUB の章が空白になる問題を修正しました。',
          'Google AI モードの回答で翻訳が抜けたり原文と混在したりする問題を修正し、訳文を改行して表示します。',
          'Quora、短いディスカッションページ、意味的な見出しを持つページで、スマート翻訳の対象範囲を改善しました。',
          '非公開フィードバックの送信時に、添付する内容に応じたデータ収集権限を要求するようにしました。'
        ]
      }
    }
  },
  {
    version: '1.11.1',
    notes: {
      'zh-CN': {
        title: '只译 1.11.1：网页内容识别与译文显示修复',
        items: [
          '修复 DEV.to 文章标题在智能翻译中漏译的问题。',
          '修复 Maxwell Forbes 文章旁注被重复翻译的问题。',
          '修复多段引用的译文无法按原结构合并显示的问题。',
          '修复 Exercism 练习说明部分内容漏译的问题。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.11.1: Page Detection and Translation Display Fixes',
        items: [
          'Fixed article titles being missed by Smart translation on DEV.to.',
          'Fixed generated sidenotes being translated twice on Maxwell Forbes articles.',
          'Fixed translations for multi-paragraph blockquotes not being merged in the original structure.',
          'Fixed parts of Exercism exercise instructions being missed by translation.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.11.1：網頁內容識別與譯文顯示修復',
        items: [
          '修復 DEV.to 文章標題在智慧翻譯中漏譯的問題。',
          '修復 Maxwell Forbes 文章旁註被重複翻譯的問題。',
          '修復多段引用的譯文無法依原結構合併顯示的問題。',
          '修復 Exercism 練習說明部分內容漏譯的問題。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.11.1：Web コンテンツ検出と翻訳表示を修正',
        items: [
          'DEV.to の記事タイトルがスマート翻訳の対象から漏れる問題を修正しました。',
          'Maxwell Forbes の記事で生成された注釈が二重に翻訳される問題を修正しました。',
          '複数段落の引用文の翻訳が元の構造どおりにまとめて表示されない問題を修正しました。',
          'Exercism の練習問題の説明の一部が翻訳されない問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '1.11.0',
    notes: {
      'zh-CN': {
        title: '只译 1.11：网页翻译覆盖与稳定性增强',
        items: [
          '新增印尼语作为网页、视频字幕、电子书和 PDF 的目标翻译语言。',
          '支持翻译开放式 Shadow DOM 中的可读内容，覆盖更多采用 Web Components 的网页。',
          '增强智能识文：广告等模块将文章切分时，仍可识别并翻译后续正文，同时更准确排除推广内容。',
          '修复动态页面在内容替换、路由切换或更新后翻译任务可能失效的问题。',
          '修复双语模式偶尔重复显示相同译文的问题。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.11: Broader Page Coverage and Better Stability',
        items: [
          'Added Indonesian as a target language for webpages, video subtitles, ebooks, and PDFs.',
          'Added translation for readable content inside open Shadow DOM, covering more pages built with Web Components.',
          'Improved Smart translation on articles split by ads and similar modules, restoring later body sections while filtering promotional content more accurately.',
          'Fixed translation tasks that could stop working after dynamic pages replaced content, changed routes, or updated.',
          'Fixed an issue that could show the same translation twice in bilingual mode.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.11：網頁翻譯涵蓋範圍與穩定性增強',
        items: [
          '新增印尼語作為網頁、影片字幕、電子書與 PDF 的目標翻譯語言。',
          '支援翻譯開放式 Shadow DOM 中的可讀內容，涵蓋更多採用 Web Components 的網頁。',
          '增強智慧識文：文章被廣告等模組切開時，仍可辨識並翻譯後續正文，同時更準確排除推廣內容。',
          '修正動態頁面在內容替換、路由切換或更新後，翻譯工作可能失效的問題。',
          '修正雙語模式偶爾重複顯示相同譯文的問題。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.11：Web 翻訳の対応範囲と安定性を強化',
        items: [
          'Web ページ、動画字幕、電子書籍、PDF の翻訳先言語にインドネシア語を追加しました。',
          'オープンな Shadow DOM 内の可読コンテンツを翻訳できるようになり、Web Components を利用したページにもより広く対応します。',
          '広告などで分割された記事でも後半の本文を検出・翻訳できるよう、スマート翻訳を改善し、宣伝コンテンツの除外精度も高めました。',
          '動的ページでコンテンツの置換、ルート変更、更新が起きた後に翻訳処理が動かなくなることがある問題を修正しました。',
          '対訳表示で同じ翻訳が重複して表示されることがある問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '1.10.0',
    notes: {
      'zh-CN': {
        title: '只译 1.10：PDF 阅读排版与公式增强',
        items: [
          '重做 PDF 阅读界面：新增页面缩略图导航、双语/仅译文/仅原文直达切换、可收起原页，以及更清晰的书架和本地版面模型状态。',
          '支持学术 PDF 的同页跨栏续段与跨页合并，减少同一段文字被重复翻译、截断或拆成多个阅读块的问题。',
          '增强数学内容排版：段内公式使用 KaTeX 还原，独立公式保留清晰原始图像，并修复上下标、图注公式和相邻公式碎片误识别。',
          '提升图表和公式图片质量：使用更高分辨率裁切、自动清理多余边缘，并支持双击放大查看。',
          'PDF 原页支持 Ctrl/⌘ + 鼠标滚轮围绕指针缩放，同时完善快捷键说明和缩放比例提示。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.10: Better PDF Layout and Math Reading',
        items: [
          'Redesigned the PDF reader with page thumbnails, direct bilingual/translation-only/original-only modes, a collapsible original page, and clearer bookshelf and local layout model states.',
          'Reconstructs paragraphs that continue across columns or pages in academic PDFs, reducing duplicate translations, truncation, and fragmented reading blocks.',
          'Improved mathematical content: inline expressions are rebuilt with KaTeX, standalone equations retain crisp source images, and recognition is more reliable for scripts, caption formulas, and neighboring equation fragments.',
          'Improved figure and equation image quality with higher-resolution crops, automatic edge cleanup, and double-click enlargement.',
          'Added pointer-anchored zoom for the original PDF page with Ctrl/Command + mouse wheel, together with updated shortcut guidance and a zoom percentage indicator.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.10：PDF 閱讀排版與公式增強',
        items: [
          '重新設計 PDF 閱讀介面：新增頁面縮圖導覽、雙語/僅譯文/僅原文快速切換、可收合原頁，以及更清楚的書架與本機版面模型狀態。',
          '支援學術 PDF 的同頁跨欄續段與跨頁合併，減少同一段文字被重複翻譯、截斷或拆成多個閱讀區塊的問題。',
          '增強數學內容排版：段內公式使用 KaTeX 還原，獨立公式保留清晰原始圖片，並修正上下標、圖說公式和相鄰公式碎片的誤判。',
          '提升圖表與公式圖片品質：使用更高解析度裁切、自動清理多餘邊緣，並支援雙擊放大查看。',
          'PDF 原頁支援 Ctrl/⌘ + 滑鼠滾輪以指標位置為中心縮放，同時補充快捷鍵說明與縮放比例提示。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.10：PDF レイアウトと数式表示を強化',
        items: [
          'PDF リーダーを刷新し、ページサムネイル、対訳/翻訳のみ/原文のみの直接切り替え、原文ページの折りたたみ、読書ライブラリとローカルレイアウトモデルの分かりやすい状態表示を追加しました。',
          '学術 PDF で段落が同一ページの段組み間や次ページへ続く場合に再結合し、重複翻訳、途中切れ、細かな読書ブロックへの分断を減らしました。',
          '数式表示を強化しました。文中数式は KaTeX で再構成し、独立数式は鮮明な原画像を維持しながら、上下付き文字、図キャプション内の数式、隣接数式の断片をより正確に判定します。',
          '図表と数式画像を高解像度で切り出し、余分な縁を自動調整するほか、ダブルクリックで拡大表示できるようにしました。',
          'Ctrl/⌘ + マウスホイールでポインター位置を基準に PDF 原文ページを拡大・縮小でき、ショートカット案内と倍率表示も追加しました。'
        ]
      }
    }
  },
  {
    version: '1.9.0',
    notes: {
      'zh-CN': {
        title: '只译 1.9：本地 PDF 阅读与翻译性能升级',
        items: [
          '新增本地 PDF 双语阅读并整合进阅读书架：支持导入本地文件、保存可访问的在线 PDF、阅读进度、原文导出，以及双语、仅译文和版面保留等显示方式。',
          '复杂 PDF 可按需下载约 23 MB 的 PP-DocLayout-M 版面模型；模型只保存在浏览器本地，可随时移除，未下载或分析失败时会自动回退到基础版面分析。',
          '升级上下文感知翻译策略，让网页、电子书和 PDF 的提示信息更贴合当前内容，同时减少不必要的上下文开销并改善长内容翻译的稳定性。',
          '完善 Google 与微软翻译的仅译文模式，优化划词翻译与语言解析切换，并改进模型列表加载和设置保存的可靠性。',
          '网页功能改为按需加载，大幅缩小始终注入页面的脚本；划词、视频字幕、输入框翻译和页面翻译只在需要时启动，减少普通浏览时的资源占用。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.9: Local PDF Reading and Faster Page Startup',
        items: [
          'Added local PDF bilingual reading to the Reading library, including local imports, saving accessible online PDFs, reading progress, original-file export, and bilingual, translation-only, and layout-preserving views.',
          'Complex PDFs can optionally download the roughly 23 MB PP-DocLayout-M layout model. It stays in local browser storage, can be removed at any time, and automatically falls back to basic layout analysis when unavailable or unsuccessful.',
          'Upgraded context-aware translation for webpages, ebooks, and PDFs so prompts better match the current content while reducing unnecessary context overhead and improving stability on long material.',
          'Improved translation-only mode for Google and Microsoft, refined switching between selection translation and language analysis, and made model-list loading and settings persistence more reliable.',
          'Moved webpage features to on-demand loading and greatly reduced the script injected into every page. Selection, video subtitles, input translation, and page translation now start only when needed.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.9：本機 PDF 閱讀與翻譯效能升級',
        items: [
          '新增本機 PDF 雙語閱讀並整合至閱讀書架：支援匯入本機檔案、儲存可存取的線上 PDF、閱讀進度、原始檔匯出，以及雙語、僅譯文和保留版面等顯示方式。',
          '複雜 PDF 可依需要下載約 23 MB 的 PP-DocLayout-M 版面模型；模型只保存在瀏覽器本機，可隨時移除，未下載或分析失敗時會自動退回基礎版面分析。',
          '升級情境感知翻譯策略，讓網頁、電子書和 PDF 的提示資訊更貼合目前內容，同時減少不必要的情境開銷並改善長內容翻譯的穩定性。',
          '完善 Google 與微軟翻譯的僅譯文模式，改善劃詞翻譯與語言解析切換，並提升模型清單載入和設定儲存的可靠性。',
          '網頁功能改為依需要載入，大幅縮小每個頁面都會注入的指令碼；劃詞、影片字幕、輸入框翻譯和頁面翻譯只會在需要時啟動。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.9：ローカル PDF 閲覧と翻訳性能を強化',
        items: [
          'ローカル PDF の対訳閲覧を読書ライブラリに統合しました。ローカルファイルの読み込み、アクセス可能なオンライン PDF の保存、進捗管理、原本の書き出し、対訳・翻訳のみ・レイアウト保持表示に対応します。',
          '複雑な PDF では約 23 MB の PP-DocLayout-M レイアウトモデルを任意でダウンロードできます。モデルはブラウザー内だけに保存され、いつでも削除でき、未導入時や解析失敗時は基本解析へ自動的に戻ります。',
          'ウェブページ、電子書籍、PDF の文脈対応翻訳を強化し、内容に合ったプロンプトを使いながら不要な文脈コストを抑え、長いコンテンツでの安定性を改善しました。',
          'Google と Microsoft の翻訳のみ表示を改善し、選択翻訳と言語解析の切り替え、モデル一覧の読み込み、設定保存の信頼性も向上しました。',
          'ウェブページ機能を必要時のみ読み込む構成へ変更し、常時注入されるスクリプトを大幅に縮小しました。選択翻訳、動画字幕、入力欄翻訳、ページ翻訳は使用時だけ起動します。'
        ]
      }
    }
  },
  {
    version: '1.8.2',
    notes: {
      'zh-CN': {
        title: '只译 1.8.2：识文翻译与 GitHub 兼容性优化',
        items: [
          '优化 GitHub 的识文翻译范围：Issues、Pull Requests、Discussions、Actions、Projects 和 Security 等页面会保留标题、说明与正文，并过滤审核状态、运行元数据、计数、筛选器和操作按钮。',
          '支持由换行标签分隔的采访、歌词和博客内容逐段翻译，减少 Metal Storm 等旧式页面的漏译与整块误译。',
          '改进复杂页面的正文识别，补齐博客页头和链接标题、动态报告流及其他分散正文内容。',
          '修复空白或无效选区误触发划词工具栏的问题，并在扩展更新导致页面上下文失效时提供更明确的重新加载提示。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.8.2: Smarter Page Detection and GitHub Compatibility',
        items: [
          'Refined Smart translation across GitHub Issues, Pull Requests, Discussions, Actions, Projects, and Security pages. Titles, descriptions, and prose are kept while review states, run metadata, counters, filters, and action buttons are excluded.',
          'Added paragraph-by-paragraph translation for interviews, lyrics, and blog content separated by line-break tags, reducing omissions and oversized translation blocks on legacy pages such as Metal Storm.',
          'Improved content detection on complex pages, restoring blog header and linked titles, dynamic report streams, and other distributed reading content.',
          'Fixed the selection toolbar appearing for empty or invalid selections and added clearer reload guidance when an extension update invalidates the current page context.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.8.2：識文翻譯與 GitHub 相容性最佳化',
        items: [
          '最佳化 GitHub 的識文翻譯範圍：Issues、Pull Requests、Discussions、Actions、Projects 和 Security 等頁面會保留標題、說明與正文，並排除審核狀態、執行中繼資料、計數、篩選器和操作按鈕。',
          '支援將以換行標籤分隔的訪談、歌詞和部落格內容逐段翻譯，減少 Metal Storm 等舊式頁面的漏譯與整塊誤譯。',
          '改善複雜頁面的正文識別，補齊部落格頁首和連結標題、動態報告串流及其他分散的閱讀內容。',
          '修正空白或無效選取範圍誤觸劃詞工具列的問題，並在擴充功能更新導致目前頁面內容失效時提供更明確的重新載入提示。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.8.2：本文検出と GitHub 互換性を改善',
        items: [
          'GitHub の Issues、Pull Requests、Discussions、Actions、Projects、Security でスマート翻訳の範囲を改善しました。タイトル、説明、本文を維持し、レビュー状態、実行メタデータ、件数、フィルター、操作ボタンを除外します。',
          '改行タグで区切られたインタビュー、歌詞、ブログを段落単位で翻訳できるようにし、Metal Storm などの旧式ページでの翻訳漏れや過大な翻訳ブロックを減らしました。',
          '複雑なページの本文検出を改善し、ブログのページヘッダーやリンク付きタイトル、動的なレポートストリームなど、分散した読み物コンテンツを補完しました。',
          '空または無効な選択範囲で選択翻訳ツールバーが表示される問題を修正し、拡張機能の更新で現在のページコンテキストが無効になった場合の再読み込み案内を明確にしました。'
        ]
      }
    }
  },
  {
    version: '1.8.1',
    notes: {
      'zh-CN': {
        title: '只译 1.8.1：网页翻译兼容性修复',
        items: [
          '修复 Reddit 信息流、展开帖子和交叉发布标题的双语显示，译文现在会稳定换行并完整展开，不再与原文挤在一起或被截断。',
          '改进复杂文章页面的双语排版与识文，修复 Wikipedia 浮动图文产生大段空白、Paul Graham 旧式页面漏译，以及正文误用 code 标签时重复英文的问题。',
          '修复网站给整页应用滤镜时悬浮翻译按钮跑到正文底部的问题，按钮现在会稳定显示在浏览器视口边缘。',
          '优化 GitHub 超长页面的翻译扫描，并补齐 Mempko 文章主副标题等正文目标，减少页面卡顿和内容遗漏。',
          '电子书书架支持点击封面直接开始阅读并改进书名显示；设置页同时补充在线语音的数据处理说明。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.8.1: Web Translation Compatibility Fixes',
        items: [
          'Fixed bilingual layout for Reddit feeds, expanded posts, and crosspost titles. Translations now wrap reliably, expand fully, and no longer collide with or get clipped by the source text.',
          'Improved bilingual layout and content handling on complex articles, fixing large gaps around Wikipedia floats, missing text on legacy Paul Graham pages, and repeated English when prose is styled with code tags.',
          'Fixed the floating translation button being positioned at the bottom of the document on sites that apply a filter to the whole page. It now stays at the viewport edge.',
          'Optimized translation scanning on very large GitHub pages and restored missing reading targets such as Mempko article titles and subtitles, reducing stalls and omissions.',
          'Ebook covers can now be clicked to start reading, shelf titles are clearer, and Settings includes additional disclosure for online speech data processing.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.8.1：網頁翻譯相容性修正',
        items: [
          '修正 Reddit 動態消息、展開貼文和交叉轉貼標題的雙語顯示；譯文現在會穩定換行並完整展開，不再與原文擠在一起或被截斷。',
          '改善複雜文章頁面的雙語排版與識文，修正 Wikipedia 浮動圖文產生大段空白、Paul Graham 舊式頁面漏譯，以及正文誤用 code 標籤時重複英文的問題。',
          '修正網站對整頁套用濾鏡時，懸浮翻譯按鈕跑到正文底部的問題；按鈕現在會穩定顯示在瀏覽器視窗邊緣。',
          '最佳化 GitHub 超長頁面的翻譯掃描，並補齊 Mempko 文章主副標題等正文目標，減少頁面卡頓與內容遺漏。',
          '電子書書架支援點擊封面直接開始閱讀並改善書名顯示；設定頁也補充了線上語音的資料處理說明。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.8.1：ウェブ翻訳の互換性を改善',
        items: [
          'Reddit のフィード、展開した投稿、クロスポストのタイトルで対訳表示を修正しました。訳文が安定して改行・展開され、原文との重なりや切り詰めを防ぎます。',
          '複雑な記事ページの対訳レイアウトと本文処理を改善し、Wikipedia のフロート画像周辺の大きな空白、Paul Graham の旧式ページでの翻訳漏れ、code タグで装飾された文章が英語のまま重複する問題を修正しました。',
          'ページ全体にフィルターを適用するサイトで、フローティング翻訳ボタンが文書末尾へ移動する問題を修正し、常にビューポート端へ表示されるようにしました。',
          '非常に長い GitHub ページの翻訳スキャンを最適化し、Mempko の記事タイトルとサブタイトルなど不足していた本文対象を補い、停止や翻訳漏れを減らしました。',
          '電子書籍の表紙をクリックして読書を開始できるようにし、本棚の書名表示を改善しました。設定にはオンライン音声のデータ処理に関する説明も追加しました。'
        ]
      }
    }
  },
  {
    version: '1.8.0',
    notes: {
      'zh-CN': {
        title: '只译 1.8：划词翻译与语言解析',
        items: [
          '重做划词翻译：选中文字后在鼠标附近显示轻量工具栏；结果卡片支持选择与复制原文、译文，切换服务、重新翻译，并可拖动且不会跑出可视区。',
          '新增自适应语言解析：单词或短语显示发音、词性、释义和语境用法；句子显示译文、结构、语法点与重点表达，并复用已配置的 AI 服务。',
          '新增划词朗读，可使用 Chrome/Edge 系统语音或 Edge 在线语音，按文本语言自动匹配音色，并支持自动、女声和男声偏好。',
          '电子书书架新增备份与恢复，可迁移 EPUB 文件、阅读进度和书签；恢复时会合并书架，不删除其他电子书。',
          '改进网页翻译稳定性，修复扩展重新加载后的整页翻译失败和 WSJ 文章标题漏译，并完成相关依赖与构建工具的安全更新。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.8: Selection Translation and Language Analysis',
        items: [
          'Rebuilt selection translation around a lightweight toolbar near the pointer. The result card now supports selecting and copying source and translated text, switching providers, retranslating, dragging, and automatic viewport containment.',
          'Added adaptive language analysis: words and short phrases show pronunciation, part of speech, definitions, and contextual usage, while sentences show translation, structure, grammar points, and key expressions using a configured AI provider.',
          'Added read-aloud for selected text with Chrome/Edge system voices or Edge online voices, automatic language matching, and Auto, Female, or Male voice preferences.',
          'Added ebook library backup and restore for EPUB files, reading progress, and bookmarks. Restoring merges the backup without deleting other ebooks.',
          'Improved webpage translation reliability by fixing full-page translation after extension reloads and missing WSJ article titles, alongside security updates for dependencies and the build toolchain.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.8：劃詞翻譯與語言解析',
        items: [
          '重新設計劃詞翻譯：選取文字後在滑鼠附近顯示輕量工具列；結果卡片支援選取與複製原文、譯文，切換服務、重新翻譯，並可拖曳且不會移出可視範圍。',
          '新增自適應語言解析：單字或短語顯示發音、詞性、釋義和語境用法；句子顯示譯文、結構、文法重點與重要表達，並沿用已設定的 AI 服務。',
          '新增劃詞朗讀，可使用 Chrome/Edge 系統語音或 Edge 線上語音，依文字語言自動配對音色，並支援自動、女聲和男聲偏好。',
          '電子書書架新增備份與還原，可移轉 EPUB 檔案、閱讀進度和書籤；還原時會合併書架，不會刪除其他電子書。',
          '改善網頁翻譯穩定性，修正擴充功能重新載入後的整頁翻譯失敗和 WSJ 文章標題漏譯，並完成相關相依套件與建置工具的安全更新。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.8：選択翻訳と言語解析',
        items: [
          '選択翻訳を刷新し、テキスト選択後にポインター付近へ軽量ツールバーを表示します。結果カードでは原文と訳文の選択・コピー、サービス切り替え、再翻訳、ドラッグ移動ができ、画面外へのはみ出しも防ぎます。',
          '適応型の言語解析を追加しました。単語や短い語句では発音、品詞、意味、文脈上の用法を、文では翻訳、構造、文法ポイント、重要表現を、設定済みの AI サービスで表示します。',
          '選択テキストの読み上げを追加しました。Chrome/Edge のシステム音声または Edge オンライン音声を使用でき、言語の自動判定と自動・女性・男性の音声設定に対応します。',
          '電子書籍の本棚にバックアップと復元を追加しました。EPUB ファイル、読書進捗、ブックマークを移行でき、復元時も他の電子書籍は削除されません。',
          '拡張機能の再読み込み後にページ全体の翻訳が失敗する問題と WSJ の記事タイトルが翻訳されない問題を修正し、関連する依存関係とビルドツールのセキュリティ更新も行いました。'
        ]
      }
    }
  },
  {
    version: '1.7.0',
    notes: {
      'zh-CN': {
        title: '只译 1.7：翻译稳定性与私下反馈',
        items: [
          '设置页新增“私下反馈”，可按需附带最近的本地翻译诊断或页面地址，并在提交前预览；诊断不包含原文、译文、密钥或自定义接口地址。',
          '扩展 OpenAI、DeepSeek、智谱、Kimi、SiliconCloud、Grok、OpenRouter、Gemini 和 Claude 等模型的推理能力适配，减少不必要的思考延迟与参数不兼容。',
          '优化网页翻译的重试策略：瞬时网络和限流错误会退避重试，无法恢复的错误会更快显示原因，减少失败段落长时间等待。',
          '恢复微软免配置翻译并改用新的 Edge 文本接口；新安装默认使用 Google，微软和 Google 仅在双语对照模式下可用。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.7: More Reliable Translation and Private Feedback',
        items: [
          'Added Private Feedback in Settings, with optional recent local diagnostics and page URL attachments plus a preview before submission. Diagnostics exclude source text, translations, keys, and custom endpoint URLs.',
          'Expanded reasoning-capability handling across OpenAI, DeepSeek, GLM, Kimi, SiliconCloud, Grok, OpenRouter, Gemini, Claude, and related models to avoid unnecessary thinking latency and incompatible parameters.',
          'Improved webpage retry behavior: transient network and rate-limit failures back off and retry, while nonrecoverable errors surface sooner instead of leaving paragraphs waiting.',
          'Restored no-configuration Microsoft translation through the new Edge text endpoint. New installs now default to Google, while Microsoft and Google are limited to bilingual mode.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.7：翻譯穩定性與私下回饋',
        items: [
          '設定頁新增「私下回饋」，可依需要附帶最近的本機翻譯診斷或頁面地址，並在提交前預覽；診斷不包含原文、譯文、金鑰或自訂介面地址。',
          '擴充 OpenAI、DeepSeek、智譜、Kimi、SiliconCloud、Grok、OpenRouter、Gemini 和 Claude 等模型的推理能力適配，減少不必要的思考延遲與參數不相容。',
          '改善網頁翻譯的重試策略：暫時性網路和頻率限制錯誤會退避重試，無法恢復的錯誤會更快顯示原因，減少失敗段落長時間等待。',
          '恢復微軟免設定翻譯並改用新的 Edge 文字介面；新安裝預設使用 Google，微軟和 Google 僅可在雙語對照模式下使用。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.7：翻訳の安定性と非公開フィードバック',
        items: [
          '設定に「非公開フィードバック」を追加しました。最近のローカル診断やページ URL を任意で添付し、送信前に確認できます。診断には原文、翻訳文、キー、カスタムエンドポイント URL は含まれません。',
          'OpenAI、DeepSeek、GLM、Kimi、SiliconCloud、Grok、OpenRouter、Gemini、Claude などの推論機能への対応を拡充し、不要な思考待ちや非対応パラメータを減らしました。',
          'ウェブページ翻訳の再試行を改善しました。一時的なネットワーク障害やレート制限は待機後に再試行し、回復不能なエラーは早めに理由を表示します。',
          '設定不要の Microsoft 翻訳を新しい Edge テキストエンドポイントで復旧しました。新規インストールでは Google を既定とし、Microsoft と Google は対訳表示でのみ利用できます。'
        ]
      }
    }
  },
  {
    version: '1.6.0',
    notes: {
      'zh-CN': {
        title: '只译 1.6：电子书阅读与网页识文增强',
        items: [
          '电子书新增仅原文、双语和仅译文三种独立显示模式，并支持绕过缓存重新翻译整章；失败时会保留原译文和阅读位置。',
          '电子书顶部新增上一章、下一章导航，并支持方向键、Page Up、Page Down、Space 等阅读快捷键；键盘图标可随时查看按键说明。',
          '改进 XDA Developers 的识文翻译，讨论摘要、Top Post、评论正文及动态加载的新评论现在都会纳入翻译。',
          '修复扩展弹窗中翻译服务下拉菜单过高、底部服务选项显示不全的问题。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.6: Better Ebook Reading and Smart Translation',
        items: [
          'Ebooks now have separate Original, Bilingual, and Translation-only display modes, plus full-chapter retranslation that bypasses the cache while preserving the previous translation and reading position on failure.',
          'Added Previous and Next chapter controls to the ebook toolbar, along with Arrow, Page Up, Page Down, and Space keyboard controls and an always-available keyboard guide.',
          'Improved Smart translation on XDA Developers so discussion summaries, Top Posts, comment text, and newly loaded comments are included.',
          'Fixed the translation service menu in the extension popup being too tall and clipping provider options near the bottom.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.6：電子書閱讀與網頁識文增強',
        items: [
          '電子書新增僅原文、雙語和僅譯文三種獨立顯示模式，並支援略過快取重新翻譯整章；失敗時會保留原譯文和閱讀位置。',
          '電子書頂部新增上一章、下一章導覽，並支援方向鍵、Page Up、Page Down、Space 等閱讀快捷鍵；鍵盤圖示可隨時查看按鍵說明。',
          '改善 XDA Developers 的識文翻譯，討論摘要、Top Post、留言正文及動態載入的新留言現在都會納入翻譯。',
          '修正擴充功能彈窗中的翻譯服務下拉選單過高、底部服務選項顯示不完整的問題。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.6：電子書籍とスマート翻訳を強化',
        items: [
          '電子書籍に原文のみ、対訳、翻訳のみの表示モードを追加し、キャッシュを使わない章全体の再翻訳にも対応しました。失敗時は以前の翻訳と読書位置を維持します。',
          '電子書籍の上部に前後の章へ移動するボタンを追加し、矢印キー、Page Up、Page Down、Space による読書操作とキーボードガイドを利用できるようにしました。',
          'XDA Developers のスマート翻訳を改善し、ディスカッション要約、Top Post、コメント本文、後から読み込まれるコメントも翻訳対象にしました。',
          '拡張機能のポップアップで翻訳サービスのメニューが高くなりすぎ、下部の選択肢が見切れる問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '1.5.0',
    notes: {
      'zh-CN': {
        title: '只译 1.5：自定义接口与字幕体验增强',
        items: [
          '自定义服务现已支持 OpenAI Compatible 与 Anthropic Compatible 协议，可预览实际请求地址并刷新远程模型列表。',
          '视频字幕新增速度优先模式，并会根据当前模型能力降低推理延迟；悬停字幕按钮可查看 FastMode 是否生效。',
          '质量模式连续超时后会自动切换速度优先，批量请求失败时采用受限单条降级，减少字幕长时间卡住。',
          '改进 Claude 等模型的能力适配、预设与退役迁移，同时保留自定义模型别名并识别带厂商命名空间的模型。',
          '改进 EPUB 封面与标题页适配、章节前后导航和主题切换，并将译文点状下划线调整为更柔和的青灰色。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.5: Custom Providers and Faster Subtitles',
        items: [
          'Custom providers now support OpenAI-compatible and Anthropic-compatible APIs, with request URL previews and remote model list refresh.',
          'Video subtitles now include a speed-priority mode that reduces reasoning latency when supported; hover over the subtitle button to check whether FastMode is active.',
          'After consecutive timeouts in quality mode, the current session automatically switches to speed priority, while failed batch requests use a bounded single-item fallback.',
          'Improved capability handling, presets, and retired-model migration for Claude and other models while preserving custom aliases and recognizing vendor-prefixed model IDs.',
          'Improved EPUB cover and title-page sizing, previous and next chapter navigation, and theme switching, with a softer blue-gray dotted underline for translated text.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.5：自訂介面與字幕體驗增強',
        items: [
          '自訂服務現已支援 OpenAI Compatible 與 Anthropic Compatible 協定，可預覽實際請求位址並重新整理遠端模型清單。',
          '影片字幕新增速度優先模式，並會依目前模型能力降低推理延遲；將滑鼠停在字幕按鈕上可查看 FastMode 是否生效。',
          '品質模式連續逾時後會自動切換速度優先，批次請求失敗時採用受限單筆降級，減少字幕長時間卡住。',
          '改善 Claude 等模型的能力適配、預設與退役遷移，同時保留自訂模型別名並識別帶廠商命名空間的模型。',
          '改善 EPUB 封面與標題頁適配、章節前後導覽和主題切換，並將譯文點狀底線調整為更柔和的青灰色。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.5：カスタム API と字幕体験を強化',
        items: [
          'カスタムサービスで OpenAI 互換 API と Anthropic 互換 API を選択できるようにし、実際のリクエスト URL の確認とリモートモデル一覧の更新に対応しました。',
          '動画字幕に速度優先モードを追加し、対応モデルでは推論レイテンシーを抑えます。字幕ボタンにポインターを合わせると FastMode の適用状態を確認できます。',
          '品質優先モードでタイムアウトが続くと速度優先へ自動的に切り替え、バッチリクエスト失敗時は制限付きの個別翻訳へフォールバックします。',
          'Claude などのモデル能力、プリセット、提供終了モデルの移行を改善し、カスタムモデルの別名を維持したままプロバイダー名付きモデル ID を認識できるようにしました。',
          'EPUB の表紙とタイトルページの表示、前後の章への移動、テーマ切り替えを改善し、翻訳文の点線をより穏やかなブルーグレーに調整しました。'
        ]
      }
    }
  },
  {
    version: '1.4.0',
    notes: {
      'zh-CN': {
        title: '只译 1.4：关于页面与隐私说明优化',
        items: [
          'Popup 的“更多”菜单新增官方网站入口，需要了解产品信息时可以直接访问。',
          '“关于只译”页面同时提供官方网站和 GitHub 源码入口，相关资源更容易找到。',
          '隐私政策现在会跟随界面语言显示，完整支持简体中文、English、繁體中文和日本語。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.4: Improved About Page and Privacy Information',
        items: [
          'Added an official website link to the popup More menu for direct access to product information.',
          'The About OnlyTranslate page now provides separate links to the official website and GitHub source code.',
          'The privacy policy now follows the interface language, with complete support for Simplified Chinese, English, Traditional Chinese, and Japanese.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.4：關於頁面與隱私說明最佳化',
        items: [
          'Popup 的「更多」選單新增官方網站入口，需要瞭解產品資訊時可以直接前往。',
          '「關於只譯」頁面同時提供官方網站和 GitHub 原始碼入口，相關資源更容易找到。',
          '隱私權政策現在會跟隨介面語言顯示，完整支援簡體中文、English、繁體中文和日本語。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.4：概要ページとプライバシー情報を改善',
        items: [
          'ポップアップの「その他」メニューから公式サイトへ直接アクセスできるようにしました。',
          '「OnlyTranslate について」ページに、公式サイトと GitHub ソースコードへのリンクをそれぞれ追加しました。',
          'プライバシーポリシーが画面の言語に合わせて表示されるようになり、簡体字中国語、英語、繁体字中国語、日本語に完全対応しました。'
        ]
      }
    }
  },
  {
    version: '1.3.2',
    notes: {
      'zh-CN': {
        title: '只译 1.3.2：Hacker News 翻译修复',
        items: [
          '修复 Hacker News 帖子标题和正文在识文模式下可能完全漏翻的问题。',
          '修复多段评论只翻译部分段落、开头首段未翻译的问题。',
          '避免将用户名、时间、积分和回复、导航等操作误作正文翻译，保持双语内容清晰。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.3.2: Hacker News Translation Fixes',
        items: [
          'Fixed Hacker News story titles and body text sometimes being skipped entirely in Smart mode.',
          'Fixed multi-paragraph comments being translated only partially, including missing opening text.',
          'Kept usernames, timestamps, scores, reply links, and navigation controls out of translated reading content.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.3.2：Hacker News 翻譯修正',
        items: [
          '修正 Hacker News 貼文標題和正文在識文模式下可能完全漏翻的問題。',
          '修正多段留言只翻譯部分段落、開頭首段未翻譯的問題。',
          '避免將使用者名稱、時間、積分和回覆、導覽等操作誤作正文翻譯，維持雙語內容清晰。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.3.2：Hacker News の翻訳を修正',
        items: [
          'スマートモードで Hacker News の投稿タイトルと本文が翻訳対象から完全に外れることがある問題を修正しました。',
          '複数段落のコメントで冒頭を含む一部だけが翻訳されない問題を修正しました。',
          'ユーザー名、時刻、スコア、返信リンク、ナビゲーション操作を本文の翻訳対象から除外しました。'
        ]
      }
    }
  },
  {
    version: '1.3.1',
    notes: {
      'zh-CN': {
        title: '只译 1.3.1：商店展示与定位更新',
        items: [
          '更新扩展包摘要，突出网页、视频字幕和本地 EPUB 的双语阅读场景。',
          '补充 Chrome Web Store 中文与全球通用截图、宣传图素材，让识文、字幕、EPUB、书架和服务选择更直观。',
          '更新 README 首屏截图与商店文案，安装前更容易看懂只译适合哪些外语阅读场景。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.3.1: Store Presentation Refresh',
        items: [
          'Updated the extension package summary to highlight bilingual reading for web pages, video subtitles, and local EPUB books.',
          'Added refreshed Chrome Web Store screenshots and promotional assets for both Chinese and global listings.',
          'Updated README preview screenshots and store copy so new users can understand the core reading scenarios more quickly.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.3.1：商店展示與定位更新',
        items: [
          '更新擴充功能套件摘要，突出網頁、影片字幕和本機 EPUB 的雙語閱讀場景。',
          '補充 Chrome Web Store 中文與全球通用截圖、宣傳圖素材，讓識文、字幕、EPUB、書架和服務選擇更直觀。',
          '更新 README 首屏截圖與商店文案，安裝前更容易看懂只譯適合哪些外語閱讀場景。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.3.1：ストア表示と位置づけを更新',
        items: [
          '拡張機能パッケージの概要を更新し、Web ページ、動画字幕、ローカル EPUB の対訳読書をより分かりやすくしました。',
          'Chrome Web Store 向けに、中国語表示用とグローバル表示用のスクリーンショット、プロモーション画像を追加しました。',
          'README の先頭画像とストア文面を更新し、インストール前に主な読書シーンを把握しやすくしました。'
        ]
      }
    }
  },
  {
    version: '1.3.0',
    notes: {
      'zh-CN': {
        title: '只译 1.3：输入框翻译增强',
        items: [
          '输入框翻译会在光标旁显示译文候选，按 Tab 确认前不会修改原输入，按 Esc 可取消。',
          '支持直接在候选框中切换目标语言，并可在设置中选择输入框翻译的默认目标语言。',
          '改进普通输入框、文本域、纯文本可编辑区域和 CodeMirror 5 的兼容性，可按完整编辑内容进行翻译和替换。',
          '设置页新增一键清理扩展、已打开网页、视频字幕和电子书的译文缓存，不会删除图书、进度、书签、设置或密钥。',
          '修复部分页面在加载时重建布局后，悬浮翻译按钮可能消失的问题。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.3: Enhanced Input-Field Translation',
        items: [
          'Input-field translation now shows a suggestion beside the caret and keeps the original text unchanged until you press Tab; press Esc to dismiss it.',
          'Switch the target language directly in the suggestion and choose the default target language for input-field translation in Settings.',
          'Improved support for standard inputs, textareas, plain editable areas, and CodeMirror 5, using the complete editor content when translating and replacing.',
          'Added one-click clearing for extension, open webpage, video subtitle, and ebook translation caches in Settings without deleting books, progress, bookmarks, settings, or API keys.',
          'Fixed the floating translation button disappearing on some pages that rebuild their layout while loading.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.3：輸入框翻譯增強',
        items: [
          '輸入框翻譯會在游標旁顯示譯文候選，按下 Tab 確認前不會修改原輸入，按下 Esc 可取消。',
          '支援直接在候選框中切換目標語言，並可在設定中選擇輸入框翻譯的預設目標語言。',
          '改善一般輸入框、文字區域、純文字可編輯區域和 CodeMirror 5 的相容性，可依完整編輯內容進行翻譯和替換。',
          '設定頁新增一鍵清除擴充功能、已開啟網頁、影片字幕和電子書的譯文快取，不會刪除圖書、進度、書籤、設定或金鑰。',
          '修正部分頁面在載入時重建版面後，浮動翻譯按鈕可能消失的問題。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.3：入力欄翻訳を強化',
        items: [
          '入力欄のカーソル付近に翻訳候補を表示し、Tab で確定するまで元の入力を変更しないようにしました。Esc で候補を閉じられます。',
          '候補上で翻訳先言語を切り替えられ、設定で入力欄翻訳の既定の翻訳先言語を選べるようにしました。',
          '標準入力欄、テキストエリア、プレーンな編集可能領域、CodeMirror 5 への対応を改善し、エディター全体の内容を正しく読み取り、置換できるようにしました。',
          '設定から拡張機能、開いている Web ページ、動画字幕、電子書籍の翻訳キャッシュをまとめて削除できるようにしました。本、読書進捗、ブックマーク、設定、API キーは削除されません。',
          '読み込み中にレイアウトを書き換えるページで、フローティング翻訳ボタンが消えることがある問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '1.2.0',
    notes: {
      'zh-CN': {
        title: '只译 1.2：电子书翻译阅读器（Beta）',
        items: [
          '新增本地 EPUB 导入和持久书架，可从 Popup 直接导入、查看最近阅读并继续打开图书。',
          '新增滚动式电子书阅读器，进入章节后自动翻译，支持双语与仅译文显示、主题、字号和行距调整。',
          '自动保存阅读进度并精确恢复位置，支持目录跳转、当前位置书签和章节末继续阅读。',
          '图书、进度和书签只保存在当前浏览器中；书架支持移除图书并同步释放对应本地空间。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.2: Ebook Translation Reader (Beta)',
        items: [
          'Added local EPUB import and a persistent library, with direct import, recent books, and continue-reading access in the popup.',
          'Added a scrolling ebook reader with automatic chapter translation, bilingual and translation-only views, themes, font size, and line spacing controls.',
          'Reading progress is saved and restored precisely, with table-of-contents navigation, location bookmarks, and end-of-chapter continuation.',
          'Books, progress, and bookmarks stay in the current browser; removing a book also releases its associated local storage.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.2：電子書翻譯閱讀器（Beta）',
        items: [
          '新增本機 EPUB 匯入和持久書架，可從 Popup 直接匯入、查看最近閱讀並繼續開啟圖書。',
          '新增捲動式電子書閱讀器，進入章節後自動翻譯，支援雙語與僅譯文顯示、主題、字級和行距調整。',
          '自動儲存閱讀進度並精確恢復位置，支援目錄跳轉、目前位置書籤和章節末繼續閱讀。',
          '圖書、進度和書籤只保存在目前瀏覽器中；從書架移除圖書時也會釋放對應的本機空間。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.2：電子書籍翻訳リーダー（Beta）',
        items: [
          'ローカル EPUB の読み込みと永続的な本棚を追加し、ポップアップから直接読み込み、最近の本を開いて読書を再開できるようにしました。',
          '章を開くと自動翻訳するスクロール式リーダーを追加し、対訳／翻訳のみ、テーマ、文字サイズ、行間の調整に対応しました。',
          '読書位置を自動保存して正確に復元し、目次移動、現在位置のブックマーク、章末から次章への移動に対応しました。',
          '本、進捗、ブックマークは現在のブラウザ内だけに保存され、本棚から削除すると関連するローカル容量も解放されます。'
        ]
      }
    }
  },
  {
    version: '1.1.1',
    notes: {
      'zh-CN': {
        title: '只译 1.1.1：网页翻译稳定性修复',
        items: [
          '修复在设置页新增尚未完成配置的翻译服务时，它会被自动设为默认服务，导致无法直接删除的问题。',
          '修复部分 Reddit 多媒体帖子正文未进入翻译范围的问题，视频帖子中的标题和正文现在可以正常翻译。',
          '改进未使用段落标签包裹的文章正文识别，连续文本以及夹有删除线格式的段落不再容易漏翻。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.1.1: Web Translation Reliability Fixes',
        items: [
          'Fixed newly added but unfinished translation services being set as the default, which could prevent them from being deleted directly in Settings.',
          'Fixed missing translations in some Reddit multimedia posts so titles and body text around video content are translated normally.',
          'Improved detection of article prose that is not wrapped in paragraph tags, including continuous text containing strikethrough formatting.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.1.1：網頁翻譯穩定性修正',
        items: [
          '修正在設定頁新增但尚未完成設定的翻譯服務時，該服務會被自動設為預設項目而無法直接刪除的問題。',
          '修正部分 Reddit 多媒體貼文正文未進入翻譯範圍的問題，影片貼文中的標題和正文現在可以正常翻譯。',
          '改進未使用段落標籤包住的文章正文識別，連續文字以及夾有刪除線格式的段落不再容易漏翻。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.1.1：Web 翻訳の安定性を改善',
        items: [
          '設定が完了していない新しい翻訳サービスが自動的に既定になり、設定画面から直接削除できなくなる問題を修正しました。',
          '一部の Reddit マルチメディア投稿が翻訳対象にならない問題を修正し、動画投稿のタイトルと本文を正常に翻訳できるようにしました。',
          '段落タグで囲まれていない記事本文の検出を改善し、取り消し線を含む連続テキストも翻訳されやすくしました。'
        ]
      }
    }
  },
  {
    version: '1.1.0',
    notes: {
      'zh-CN': {
        title: '只译 1.1：内置图文帮助',
        items: [
          '设置页新增可搜索的内置帮助中心，操作说明和界面截图随扩展提供，无网络时也能查看。',
          '弹窗底部新增常驻“帮助”入口，集中说明识文与全页、双语与仅译文、划词、悬停、输入框和视频字幕的使用方法。',
          '补充 Chrome 内置翻译、DeepSeek、SiliconCloud 和自定义网关的配置与排障说明，连接测试提示也完整支持四种界面语言。',
          '修复包含 MathJax 行内公式的正文段落可能漏翻的问题。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.1: Built-in Visual Help',
        items: [
          'Added a searchable help center in Settings, with instructions and interface screenshots bundled for offline access.',
          'Added a permanent Help entry in the popup covering Smart and Full page scopes, bilingual and translation-only display, selection, hover, input-field, and video subtitle translation.',
          'Added setup and troubleshooting guidance for Chrome built-in translation, DeepSeek, SiliconCloud, and custom gateways, with connection-test messages fully localized in all four interface languages.',
          'Fixed body paragraphs containing inline MathJax formulas sometimes being skipped during translation.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.1：內建圖文說明',
        items: [
          '設定頁新增可搜尋的內建說明中心，操作說明和介面截圖隨擴充功能提供，沒有網路時也能查看。',
          '彈出視窗底部新增常駐「說明」入口，集中介紹識文與全頁、雙語與僅譯文、選取、懸停、輸入框和影片字幕翻譯的使用方法。',
          '補充 Chrome 內建翻譯、DeepSeek、SiliconCloud 和自訂閘道的設定與疑難排解說明，連線測試提示也完整支援四種介面語言。',
          '修復包含 MathJax 行內公式的正文段落可能漏翻的問題。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.1：画像付きヘルプを内蔵',
        items: [
          '設定画面に検索可能なヘルプセンターを追加しました。操作説明と画面イメージは拡張機能に同梱され、オフラインでも確認できます。',
          'ポップアップ下部に常設の「ヘルプ」入口を追加し、スマート／ページ全体、バイリンガル／翻訳のみ、選択、ホバー、入力欄、動画字幕翻訳の使い方をまとめました。',
          'Chrome 内蔵翻訳、DeepSeek、SiliconCloud、カスタムゲートウェイの設定とトラブルシューティングを追加し、接続テストのメッセージも 4 つの表示言語に対応しました。',
          'MathJax のインライン数式を含む本文段落が翻訳されないことがある問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '1.0.0',
    notes: {
      'zh-CN': {
        title: '只译 1.0：字幕翻译全面升级',
        items: [
          '重构视频字幕翻译流程，自动清理重复与滚动字幕，并结合上下文智能分段，让连续对话的译文更完整、更自然。',
          '新增播放感知调度、前台追赶和后台预取，拖动进度或连续播放时能更快补齐当前字幕，接口异常时也会自动回退。',
          '新增隐私友好的本地字幕缓存，相同视频可复用已翻译片段；缓存最多保留 30 天，支持一键清空，隐身窗口不会读写。',
          '新增按翻译服务控制思考模式，并继续修复部分文章段落漏翻，让网页与字幕翻译更容易在质量和速度之间取舍。'
        ]
      },
      'en-US': {
        title: 'OnlyTranslate 1.0: A Major Subtitle Upgrade',
        items: [
          'Rebuilt the video subtitle pipeline to clean up duplicate and scrolling captions and segment dialogue with surrounding context for more complete, natural translations.',
          'Added playback-aware scheduling, foreground catch-up, and background prefetch so current captions fill in faster after seeking or during continuous playback, with graceful fallback on service errors.',
          'Added a privacy-friendly local subtitle cache that reuses translated segments for the same video; entries last up to 30 days, can be cleared with one click, and are never used in incognito windows.',
          'Added per-service reasoning controls and fixed additional missed article paragraphs, making it easier to balance translation quality and speed across webpages and subtitles.'
        ]
      },
      'zh-TW': {
        title: '只譯 1.0：字幕翻譯全面升級',
        items: [
          '重構影片字幕翻譯流程，自動清理重複與捲動字幕，並結合上下文智慧分段，讓連續對話的譯文更完整、更自然。',
          '新增播放感知調度、前景追趕和背景預取，拖動進度或連續播放時能更快補齊當前字幕，介面異常時也會自動回退。',
          '新增隱私友善的本機字幕快取，相同影片可重複使用已翻譯片段；快取最多保留 30 天，支援一鍵清空，無痕視窗不會讀寫。',
          '新增依翻譯服務控制思考模式，並繼續修復部分文章段落漏翻，讓網頁與字幕翻譯更容易在品質和速度之間取舍。'
        ]
      },
      'ja-JP': {
        title: 'OnlyTranslate 1.0：字幕翻訳を全面的に強化',
        items: [
          '動画字幕の翻訳パイプラインを再構築し、重複やスクロール式字幕を自動的に整理した上で、周辺の文脈を使って会話を分割し、より完全で自然な訳文を生成します。',
          '再生状況に応じたスケジューリング、表示中字幕の追い上げ、バックグラウンドの先読みを追加し、シーク後や連続再生中でも現在の字幕を素早く補完し、サービスエラー時は自動的にフォールバックします。',
          '同じ動画の翻訳済み区間を再利用できる、プライバシーに配慮したローカル字幕キャッシュを追加しました。保存期間は最長 30 日で、ワンクリックで消去でき、シークレットウィンドウでは使用されません。',
          '翻訳サービスごとの思考モード設定を追加し、一部の記事段落が翻訳されない問題も修正し、Web ページと字幕の品質と速度のバランスを調整しやすくしました。'
        ]
      }
    }
  },
  {
    version: '0.9.1',
    notes: {
      'zh-CN': {
        title: '悬浮入口图标修正',
        items: [
          '修正悬浮翻译入口旁的“更多”按钮图标，不再显示成像占位头像一样的怪异圆点。',
          '更多入口现在使用清晰的三点图标，和右侧主翻译按钮的职责区分更明确。',
          '优化小圆按钮里的图标尺寸和显示方式，减少页面悬浮控件的视觉干扰。'
        ]
      },
      'en-US': {
        title: 'Floating Entry Icon Fix',
        items: [
          'Fixed the More button beside the floating translation entry so it no longer looks like an odd placeholder avatar.',
          'The More entry now uses a clear three-dot icon, making it easier to distinguish from the primary translate button.',
          'Improved the icon sizing and rendering inside the small round button to reduce visual noise on the page.'
        ]
      },
      'zh-TW': {
        title: '懸浮入口圖示修正',
        items: [
          '修正懸浮翻譯入口旁的「更多」按鈕圖示，不再顯示得像奇怪的佔位頭像。',
          '更多入口現在使用清楚的三點圖示，和右側主要翻譯按鈕的用途區分更明確。',
          '優化小圓按鈕中的圖示尺寸和顯示方式，減少頁面懸浮控制項的視覺干擾。'
        ]
      },
      'ja-JP': {
        title: 'フローティング入口のアイコン修正',
        items: [
          'フローティング翻訳入口の横にある「More」ボタンが、不自然なプレースホルダー画像のように見える問題を修正しました。',
          'More 入口は分かりやすい三点アイコンになり、右側のメイン翻訳ボタンとの役割がより明確になりました。',
          '小さな丸ボタン内のアイコンサイズと表示を調整し、ページ上の視覚的な違和感を減らしました。'
        ]
      }
    }
  },
  {
    version: '0.9.0',
    notes: {
      'zh-CN': {
        title: '悬浮翻译入口更顺手',
        items: [
          '点击页面小圆球现在会直接翻译或还原当前页面，常用操作不用再移动到长工具条末端。',
          '新增独立的“更多”入口，用来展开翻译范围、服务切换和设置，避免和主翻译动作混在一起。',
          '优化悬浮入口在左右两侧的排列，小圆球始终贴近屏幕边缘，拖动后的点击也会更稳。',
          '修复 Substack 文章下方 Comments 和 Restacks 切换后评论、转发内容漏翻的问题。'
        ]
      },
      'en-US': {
        title: 'A Smoother Floating Translation Entry',
        items: [
          'Clicking the floating page button now translates or restores the current page directly, so the everyday action no longer requires reaching across the long toolbar.',
          'Added a separate More entry for translation scope, service switching, and settings, keeping the primary translation action distinct.',
          'Improved the left/right layout of the floating entry so the round button stays close to the screen edge and clicks after dragging feel more reliable.',
          'Fixed missed translations for Substack Comments and Restacks after switching between the two discussion tabs.'
        ]
      },
      'zh-TW': {
        title: '懸浮翻譯入口更順手',
        items: [
          '點擊頁面小圓球現在會直接翻譯或還原目前頁面，常用操作不用再移到長工具列末端。',
          '新增獨立的「更多」入口，用來展開翻譯範圍、服務切換和設定，避免和主要翻譯動作混在一起。',
          '優化懸浮入口在左右兩側的排列，小圓球始終貼近螢幕邊緣，拖動後的點擊也會更穩。',
          '修復 Substack 文章下方 Comments 和 Restacks 切換後評論、轉發內容漏翻的問題。'
        ]
      },
      'ja-JP': {
        title: 'フローティング翻訳入口をより使いやすく',
        items: [
          'ページ上の丸いフローティングボタンをクリックすると、現在のページを直接翻訳または復元できるようになりました。',
          '翻訳範囲、サービス切り替え、設定を開くための独立した More 入口を追加し、主な翻訳操作と分けました。',
          '左右どちらに置いても丸いボタンが画面端に近い位置を保つよう、フローティング入口の並びを改善しました。',
          'Substack の Comments と Restacks を切り替えた後に、コメントやリスタック本文が翻訳されない問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '0.8.0',
    notes: {
      'zh-CN': {
        title: '批量翻译与正文识别升级',
        items: [
          '新增网页批量翻译队列，支持合并请求、失败回退和取消处理，长页面翻译更稳。',
          '恢复“可视区优先、后台继续”的翻译调度，先翻当前看到的内容，再持续处理页面其他区域。',
          '优化长文档扫描性能，减少动态页面和整页翻译时的卡顿、卡死和重复计算。',
          '修复多类新闻、论文、更新日志页面的标题、摘要、导语和图文混排正文漏翻问题。'
        ]
      },
      'en-US': {
        title: 'Batch Translation and Article Detection Upgrade',
        items: [
          'Added a batch translation queue for webpages with request merging, failure fallback, and cancellation handling for more reliable long-page translation.',
          'Restored viewport-first scheduling with background continuation, translating what you see first while the rest of the page keeps progressing.',
          'Improved long-document scanning performance to reduce stalls, freezes, and repeated work on dynamic pages and full-page translation.',
          'Fixed missed titles, abstracts, summaries, leads, and image-wrapped article paragraphs across news, research, and changelog pages.'
        ]
      },
      'zh-TW': {
        title: '批量翻譯與正文識別升級',
        items: [
          '新增網頁批量翻譯佇列，支援合併請求、失敗回退和取消處理，長頁面翻譯更穩。',
          '恢復「可視區優先、背景繼續」的翻譯調度，先翻目前看到的內容，再持續處理頁面其他區域。',
          '優化長文件掃描效能，減少動態頁面和整頁翻譯時的卡頓、卡死和重複計算。',
          '修復多類新聞、論文、更新日誌頁面的標題、摘要、導語和圖文混排正文漏翻問題。'
        ]
      },
      'ja-JP': {
        title: 'バッチ翻訳と本文検出を強化',
        items: [
          'Web ページ向けのバッチ翻訳キューを追加し、リクエスト統合、失敗時のフォールバック、キャンセル処理により長いページの翻訳が安定しました。',
          '表示中の範囲を優先しつつバックグラウンドで続きを翻訳するスケジューリングを復元し、今見ている内容から先に翻訳されます。',
          '長い文書のスキャン性能を改善し、動的ページや全ページ翻訳での停止、固まり、重複計算を減らしました。',
          'ニュース、論文、更新履歴ページで、タイトル、要約、リード文、画像付き本文段落が翻訳されない問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '0.7.0',
    notes: {
      'zh-CN': {
        title: '网页识别与双语排版增强',
        items: [
          '改进旧式文章页面、嵌套目录和多层列表的识文能力，减少 Paul Graham、技术博客目录等页面中的漏翻。',
          '优化双语译文插入布局，标题、卡片和弹性布局中的译文更不容易挤在同一行或破坏原页面排版。',
          '新增行内代码、变量和数学内容保护，翻译技术文章和文档时更好保留代码片段、公式与周围正文。',
          '修复弹窗和页面浮动工具条的翻译/还原状态同步，入口状态现在更一致。'
        ]
      },
      'en-US': {
        title: 'Better Page Detection and Bilingual Layout',
        items: [
          'Improved smart detection for legacy article pages, nested tables of contents, and multi-level lists, reducing missed translations on pages such as Paul Graham essays and technical blog outlines.',
          'Improved bilingual insertion layout so translations around headings, cards, and flex-style layouts are less likely to crowd the original text or disturb the page.',
          'Added protection for inline code, variables, and math content so technical articles and documentation keep code snippets, formulas, and surrounding prose in better shape.',
          'Fixed state sync between the popup and floating page toolbar so translate and restore actions stay consistent across entry points.'
        ]
      },
      'zh-TW': {
        title: '網頁識別與雙語排版增強',
        items: [
          '改進舊式文章頁面、巢狀目錄和多層列表的識文能力，減少 Paul Graham、技術部落格目錄等頁面中的漏翻。',
          '優化雙語譯文插入版面，標題、卡片和彈性版面中的譯文更不容易擠在同一行或破壞原頁面排版。',
          '新增內嵌程式碼、變數和數學內容保護，翻譯技術文章和文件時更好保留程式碼片段、公式與周圍正文。',
          '修復彈窗和頁面浮動工具列的翻譯/還原狀態同步，入口狀態現在更一致。'
        ]
      },
      'ja-JP': {
        title: 'ページ検出とバイリンガル表示を強化',
        items: [
          '古い形式の記事ページ、入れ子の目次、多階層リストのスマート検出を改善し、Paul Graham のエッセイや技術ブログの目次などで翻訳漏れを減らしました。',
          '見出し、カード、flex レイアウト付近のバイリンガル挿入を改善し、訳文が原文と同じ行に詰まったりページレイアウトを崩したりしにくくなりました。',
          'インラインコード、変数、数式の保護を追加し、技術記事やドキュメントでコード片、数式、周辺の本文をより自然に保ちます。',
          'ポップアップとページ上のフローティングツールバーの翻訳/復元状態同期を修正し、どの入口から操作しても状態が揃うようになりました。'
        ]
      }
    }
  },
  {
    version: '0.6.0',
    notes: {
      'zh-CN': {
        title: '页面浮动工具条升级',
        items: [
          '点击页面浮动入口会展开分离式胶囊工具条，翻译、还原、设置入口更集中也更清爽。',
          '可以直接在页面上切换“识文”和“全页”翻译范围，不必每次回到弹窗或设置页调整。',
          '浮动工具条支持快速切换已配置的翻译服务，当前服务状态在页面内一眼可见。',
          '优化页面翻译快捷键和工具条文案，翻译与还原状态表达更准确。'
        ]
      },
      'en-US': {
        title: 'Floating Page Toolbar Upgrade',
        items: [
          'The floating page entry now opens a detached capsule toolbar, bringing translate, restore, and settings actions into one cleaner control.',
          'You can switch between Smart and Full-page translation directly on the page without returning to the popup or settings page.',
          'The toolbar lets you quickly switch between configured translation services and shows the active service in place.',
          'Improved page-translation shortcut and toolbar labels so translate and restore states are clearer.'
        ]
      },
      'zh-TW': {
        title: '頁面浮動工具列升級',
        items: [
          '點擊頁面浮動入口會展開分離式膠囊工具列，翻譯、還原和設定入口更集中也更清爽。',
          '可以直接在頁面上切換「識文」和「全頁」翻譯範圍，不必每次回到彈窗或設定頁調整。',
          '浮動工具列支援快速切換已設定的翻譯服務，當前服務狀態可在頁面內直接查看。',
          '優化頁面翻譯快捷鍵和工具列文案，翻譯與還原狀態表達更準確。'
        ]
      },
      'ja-JP': {
        title: 'ページ上のフローティングツールバーを刷新',
        items: [
          'ページ上のフローティング入口をクリックすると、独立したカプセル型ツールバーが開き、翻訳、復元、設定をより扱いやすくまとめました。',
          'ポップアップや設定ページに戻らず、ページ上で「スマート」と「全ページ」の翻訳範囲を切り替えられます。',
          '設定済みの翻訳サービスをツールバーから素早く切り替えられ、現在のサービスもその場で確認できます。',
          'ページ翻訳のショートカットとツールバー文言を見直し、翻訳中と復元の状態がより分かりやすくなりました。'
        ]
      }
    }
  },
  {
    version: '0.5.7',
    notes: {
      'zh-CN': {
        title: '嵌套列表与引用内容翻译修复',
        items: [
          '修复 Smashing Magazine 等文章中嵌套列表前导文字漏翻的问题，父列表文字和子列表内容会分别进入翻译。',
          '改进列表项、定义说明、引用和图片说明中“文字 + 子块”结构的识别，减少父子内容合并或直接文字漏掉的情况。',
          '修复部分嵌入式 X/Twitter 引用块、博客摘录和说明框中的正文内容没有被识文翻译命中的问题。',
          '优化临时翻译目标的清理，翻译被跳过或页面动态再扫描后不再留下多余的内部包装节点。'
        ]
      },
      'en-US': {
        title: 'Nested List and Quote Translation Fixes',
        items: [
          'Fixed missed leading text in nested article lists, such as Smashing Magazine examples where parent list text and child list details should translate separately.',
          'Improved detection for list items, definition text, quotes, and captions that mix direct text with nested blocks, reducing merged or missed translation targets.',
          'Fixed missed readable text in embedded X/Twitter quotes, blog excerpts, and note-style content blocks during manual page-text translation.',
          'Improved cleanup for temporary translation targets so skipped translations and dynamic rescans do not leave extra internal wrapper nodes behind.'
        ]
      },
      'zh-TW': {
        title: '巢狀列表與引用內容翻譯修復',
        items: [
          '修復 Smashing Magazine 等文章中巢狀列表前導文字漏翻的問題，父列表文字和子列表內容會分別進入翻譯。',
          '改進列表項目、定義說明、引用和圖片說明中「文字 + 子區塊」結構的識別，減少父子內容合併或直接文字漏掉的情況。',
          '修復部分嵌入式 X/Twitter 引用區塊、部落格摘錄和說明框中的正文內容沒有被識文翻譯命中的問題。',
          '優化臨時翻譯目標的清理，翻譯被跳過或頁面動態重新掃描後不再留下多餘的內部包裝節點。'
        ]
      },
      'ja-JP': {
        title: '入れ子リストと引用文の翻訳修正',
        items: [
          'Smashing Magazine などの記事で、入れ子リストの親項目の先頭テキストが翻訳されない問題を修正しました。',
          'リスト項目、定義説明、引用、キャプションで「直接の文章 + 子ブロック」が混在する構造の検出を改善し、結合や翻訳漏れを減らしました。',
          '埋め込み X/Twitter 引用、ブログ抜粋、注記風の本文ブロックが識文翻訳で拾われないことがある問題を修正しました。',
          '一時的な翻訳対象の後片付けを改善し、翻訳をスキップした後や動的な再スキャン後に余分な内部ラッパーが残らないようにしました。'
        ]
      }
    }
  },
  {
    version: '0.5.6',
    notes: {
      'zh-CN': {
        title: '文章识别与标题漏翻修复',
        items: [
          '修复 archive.md、Substack、SemiAnalysis 和 Claude 帮助页等文章开头、标题或短说明漏翻的问题。',
          '改进正文识别逻辑，带有分享、订阅、相关内容等词的真实正文不再容易被误判跳过。',
          '优化带按钮和链接的文章区块处理，正文里出现 Copy、Share、Subscribe 等操作时仍能保留可读内容。',
          '补充多组网页结构回归样本，降低后续版本再次出现漏翻和误杀的风险。'
        ]
      },
      'en-US': {
        title: 'Article Detection and Missed Title Fixes',
        items: [
          'Fixed missed translations for article openings, titles, and short descriptions on pages such as archive.md, Substack, SemiAnalysis, and Claude Help.',
          'Improved article detection so real content mentioning share, subscribe, related, or similar words is less likely to be skipped by mistake.',
          'Improved handling for article blocks that contain buttons and links, keeping readable content even when actions such as Copy, Share, or Subscribe are nearby.',
          'Added more webpage-structure regression samples to reduce future missed translations and false skips.'
        ]
      },
      'zh-TW': {
        title: '文章識別與標題漏翻修復',
        items: [
          '修復 archive.md、Substack、SemiAnalysis 和 Claude 說明頁等文章開頭、標題或短說明漏翻的問題。',
          '改進正文識別邏輯，帶有分享、訂閱、相關內容等字詞的真實正文不再容易被誤判跳過。',
          '優化帶有按鈕和連結的文章區塊處理，正文裡出現 Copy、Share、Subscribe 等操作時仍能保留可讀內容。',
          '補充多組網頁結構回歸樣本，降低後續版本再次出現漏翻和誤殺的風險。'
        ]
      },
      'ja-JP': {
        title: '記事検出とタイトル翻訳漏れの修正',
        items: [
          'archive.md、Substack、SemiAnalysis、Claude ヘルプなどで、記事冒頭、タイトル、短い説明が翻訳されない問題を修正しました。',
          '本文検出を改善し、share、subscribe、related などの語を含む実際の本文が誤って除外されにくくなりました。',
          'ボタンやリンクを含む記事ブロックの処理を改善し、Copy、Share、Subscribe などの操作が近くにあっても読み物としての内容を保持します。',
          '複数のページ構造回帰サンプルを追加し、今後の翻訳漏れや誤除外の再発リスクを減らしました。'
        ]
      }
    }
  },
  {
    version: '0.5.5',
    notes: {
      'zh-CN': {
        title: '论坛回复翻译与稳定性修复',
        items: [
          '修复 Ziggit/Discourse 帖子回复中，带有内联代码的短段落漏翻的问题。',
          '改进动态论坛页的补扫识别，新增回复和正文旁的新段落更容易进入翻译范围。',
          '优化页面翻译入口、悬浮球快捷键、手动触发和输入框翻译的初始化稳定性。',
          '补充回归测试和发布前检查，降低升级后再次出现漏翻或误翻的风险。'
        ]
      },
      'en-US': {
        title: 'Forum Reply Translation and Stability Fixes',
        items: [
          'Fixed missed translations for short Ziggit/Discourse reply paragraphs that contain inline code.',
          'Improved follow-up scanning on dynamic forum pages so new replies and nearby readable paragraphs are picked up more reliably.',
          'Improved initialization stability for page translation, floating-ball shortcuts, manual triggers, and input-box translation.',
          'Expanded regression coverage and release checks to reduce the chance of translation misses or false positives after updates.'
        ]
      },
      'zh-TW': {
        title: '論壇回覆翻譯與穩定性修復',
        items: [
          '修復 Ziggit/Discourse 帖子回覆中，帶有內嵌程式碼的短段落漏翻問題。',
          '改進動態論壇頁的補掃識別，新增回覆和正文旁的新段落更容易進入翻譯範圍。',
          '優化頁面翻譯入口、懸浮球快捷鍵、手動觸發和輸入框翻譯的初始化穩定性。',
          '補充回歸測試和發布前檢查，降低升級後再次出現漏翻或誤翻的風險。'
        ]
      },
      'ja-JP': {
        title: 'フォーラム返信翻訳と安定性の修正',
        items: [
          'Ziggit/Discourse の返信で、インラインコードを含む短い段落が翻訳されない問題を修正しました。',
          '動的なフォーラムページの再検出を改善し、新しい返信や本文付近の段落をより確実に翻訳対象にしました。',
          'ページ翻訳、フローティングボールのショートカット、手動トリガー、入力欄翻訳の初期化をより安定させました。',
          '回帰テストとリリース前チェックを追加し、更新後の翻訳漏れや誤検出のリスクを減らしました。'
        ]
      }
    }
  },
  {
    version: '0.5.4',
    notes: {
      'zh-CN': {
        title: '识文性能与论坛页修复',
        items: [
          '优化大型新闻、门户和直播类页面的识文扫描，减少导航、广告、推荐区域带来的卡顿。',
          '新增共享扫描缓存和扫描预算，页面动态更新时会合并补扫，翻译响应更稳定。',
          '修复 Ziggit/Discourse 论坛主题列表标题无法进入翻译范围的问题。',
          '补充 Heavy 页面、直播流页面和论坛列表回归样本，降低识文规则反复风险。'
        ]
      },
      'en-US': {
        title: 'Content Detection Performance and Forum Fixes',
        items: [
          'Optimized content detection on large news, portal, and live-style pages to reduce slowdown from navigation, ads, and recommendation areas.',
          'Added shared scan caching and scan budgets so dynamic page updates are batched and translated more reliably.',
          'Fixed Ziggit/Discourse forum topic list titles not being included in the translation scope.',
          'Added regression fixtures for Heavy pages, live-like pages, and forum lists to reduce content-detection rule regressions.'
        ]
      },
      'zh-TW': {
        title: '識文效能與論壇頁修復',
        items: [
          '優化大型新聞、入口網站和直播類頁面的識文掃描，減少導覽、廣告、推薦區域造成的卡頓。',
          '新增共用掃描快取和掃描預算，頁面動態更新時會合併補掃，翻譯反應更穩定。',
          '修復 Ziggit/Discourse 論壇主題列表標題無法進入翻譯範圍的問題。',
          '補充 Heavy 頁面、直播流頁面和論壇列表回歸樣本，降低識文規則反覆風險。'
        ]
      },
      'ja-JP': {
        title: 'コンテンツ検出の高速化とフォーラム修正',
        items: [
          '大型ニュース、ポータル、ライブ形式のページで、ナビゲーション、広告、推薦エリアによる検出の遅さを軽減しました。',
          '共有スキャンキャッシュとスキャン上限を追加し、動的なページ更新をまとめて再検出できるようにしました。',
          'Ziggit/Discourse のフォーラム一覧で、トピックタイトルが翻訳対象に入らない問題を修正しました。',
          'Heavy ページ、ライブ風ページ、フォーラム一覧の回帰サンプルを追加し、検出ルールの揺り戻しを抑えました。'
        ]
      }
    }
  },
  {
    version: '0.5.3',
    notes: {
      'zh-CN': {
        title: '站点翻译排版修复',
        items: [
          '修复 Decrypt 文章页标题和部分正文段落漏翻的问题。',
          '修复 GitHub Pull Request 评论翻译挤在一起的问题，段落和列表会按原结构显示译文。',
          '修复 Asterisk 文章页顶部章节导航被误翻译的问题。',
          '继续减少阅读模式下侧栏、目录和页面控件对正文翻译的干扰。'
        ]
      },
      'en-US': {
        title: 'Site Translation Layout Fixes',
        items: [
          'Fixed missing title and article paragraph translations on Decrypt article pages.',
          'Fixed GitHub Pull Request comment translations being grouped at the bottom instead of following each paragraph and list item.',
          'Fixed Asterisk article progress navigation being translated as extra page content.',
          'Reduced sidebar, table-of-contents, and page-control noise in article translation targets.'
        ]
      },
      'zh-TW': {
        title: '站點翻譯排版修復',
        items: [
          '修復 Decrypt 文章頁標題和部分正文段落漏翻的問題。',
          '修復 GitHub Pull Request 留言譯文擠在一起的問題，段落和列表會依照原結構顯示譯文。',
          '修復 Asterisk 文章頁頂部章節導覽被誤翻譯的問題。',
          '持續減少閱讀模式下側欄、目錄和頁面控制項對正文翻譯的干擾。'
        ]
      },
      'ja-JP': {
        title: 'サイト翻訳レイアウトの修正',
        items: [
          'Decrypt の記事ページでタイトルや一部本文段落が翻訳されない問題を修正しました。',
          'GitHub Pull Request コメントの翻訳が末尾にまとまって表示される問題を修正し、段落やリスト項目ごとに表示されるようにしました。',
          'Asterisk の記事ページで上部の章ナビゲーションが余分な本文として翻訳される問題を修正しました。',
          '記事翻訳時にサイドバー、目次、ページ操作部品が本文翻訳に混ざるケースを減らしました。'
        ]
      }
    }
  },
  {
    version: '0.5.2',
    notes: {
      'zh-CN': {
        title: '页面翻译识别与排版修复',
        items: [
          '修复部分文章正文段落被误判为作者信息而漏翻的问题，包含链接的长段落也能正常进入翻译范围。',
          '优化代码、键盘按键和终端示例等内联格式，双语显示时会尽量保留原页面样式。',
          '改进 Claude 学习页等文档页面的侧栏内容识别，比较卡片和详情区不再容易漏翻。',
          '修复划词翻译在服务可用时仍提示访问令牌未配置的问题。'
        ]
      },
      'en-US': {
        title: 'Page Translation Detection and Layout Fixes',
        items: [
          'Fixed article paragraphs being mistaken for author metadata, so long linked paragraphs are included in translation again.',
          'Improved inline formatting preservation for code, keyboard keys, and terminal examples in bilingual output.',
          'Improved document-page side content detection, including comparison cards and detail sections on Claude learning pages.',
          'Fixed selection translation showing an access-token warning even when the active translation service was usable.'
        ]
      },
      'zh-TW': {
        title: '頁面翻譯識別與排版修復',
        items: [
          '修復部分文章正文段落被誤判為作者資訊而漏翻的問題，包含連結的長段落也能正常進入翻譯範圍。',
          '優化程式碼、鍵盤按鍵和終端範例等內嵌格式，雙語顯示時會盡量保留原頁面樣式。',
          '改進 Claude 學習頁等文件頁面的側欄內容識別，比較卡片和詳細資訊區不再容易漏翻。',
          '修復劃詞翻譯在服務可用時仍提示存取權杖未設定的問題。'
        ]
      },
      'ja-JP': {
        title: 'ページ翻訳の検出とレイアウト修正',
        items: [
          '記事本文の段落が著者情報として誤判定され、一部翻訳されない問題を修正しました。リンクを含む長い段落も翻訳対象になります。',
          'コード、キーボード入力、端末例などのインライン形式を改善し、バイリンガル表示でも元の見た目をできるだけ維持します。',
          'Claude 学習ページなどのドキュメントページで、比較カードや詳細セクションの検出を改善しました。',
          '利用可能な翻訳サービスがある場合でも、選択翻訳でアクセストークン未設定の警告が出る問題を修正しました。'
        ]
      }
    }
  },
  {
    version: '0.5.1',
    notes: {
      'zh-CN': {
        title: '更新说明支持多语言',
        items: [
          '扩展内更新说明会跟随界面语言显示，中文、英文、繁体中文和日文用户都能直接阅读。',
          'Popup 和 Options 关于页共用同一份多语言更新说明，避免两个入口内容不一致。',
          '发布前校验会检查目标版本的多语言文案，减少后续版本漏写说明的风险。'
        ]
      },
      'en-US': {
        title: 'Multilingual Release Notes',
        items: [
          'In-extension release notes now follow the interface language across Chinese, English, Traditional Chinese, and Japanese.',
          'The Popup and Options About page read from the same localized release notes so both entry points stay consistent.',
          'Release readiness checks now validate localized notes for the target version to prevent missing user-facing copy.'
        ]
      },
      'zh-TW': {
        title: '更新說明支援多語言',
        items: [
          '擴充套件內的更新說明會跟隨介面語言顯示，中文、英文、繁體中文和日文使用者都能直接閱讀。',
          'Popup 和 Options 關於頁共用同一份多語言更新說明，避免兩個入口內容不一致。',
          '發布前校驗會檢查目標版本的多語言文案，降低後續版本漏寫說明的風險。'
        ]
      },
      'ja-JP': {
        title: 'リリースノートの多言語対応',
        items: [
          '拡張機能内のリリースノートが表示言語に合わせて、中国語、英語、繁体字中国語、日本語で表示されます。',
          'Popup と Options の About ページが同じ多言語リリースノートを参照し、表示内容のずれを防ぎます。',
          'リリース前チェックで対象バージョンの多言語文言を検証し、今後の記載漏れを減らします。'
        ]
      }
    }
  },
  {
    version: '0.5.0',
    notes: {
      'zh-CN': {
        title: 'GitHub 页面翻译与服务选择优化',
        items: [
          '修复 GitHub 搜索结果页仓库描述漏翻，同时避免筛选栏、排序按钮和结果元信息被误翻译。',
          '修复 GitHub Issue 和 Pull Request 列表标题漏翻，列表标签和元信息会继续保持原样。',
          '优化 GitHub 搜索页右侧赞助提示的译文位置，避免译文出现在 ProTip 等无关区域。',
          '精简 Popup 翻译服务列表，移除旧的固定自定义接口入口，并将分组文案改得更清晰。',
          '修正 New API 一键填充逻辑，配置会直接写入 New API 服务，不再走旧自定义接口。'
        ]
      },
      'en-US': {
        title: 'GitHub Translation and Service Picker Improvements',
        items: [
          'Fixed missing translations for GitHub repository search descriptions while keeping filters, sort controls, and result metadata untouched.',
          'Fixed missing translations for GitHub Issue and Pull Request list titles while preserving labels and list metadata.',
          'Improved translation placement for the sponsor suggestion on GitHub search pages so translated text no longer appears in unrelated ProTip areas.',
          'Simplified the Popup translation service list by removing the old fixed custom interface entry and clarifying group labels.',
          'Fixed New API one-click filling so configuration is written directly to the New API service instead of the old custom interface.'
        ]
      },
      'zh-TW': {
        title: 'GitHub 頁面翻譯與服務選擇優化',
        items: [
          '修復 GitHub 搜尋結果頁倉庫描述漏翻，同時避免篩選欄、排序按鈕和結果中繼資訊被誤翻譯。',
          '修復 GitHub Issue 和 Pull Request 列表標題漏翻，列表標籤和中繼資訊會繼續保持原樣。',
          '優化 GitHub 搜尋頁右側贊助提示的譯文位置，避免譯文出現在 ProTip 等無關區域。',
          '精簡 Popup 翻譯服務列表，移除舊的固定自訂介面入口，並讓分組文案更清楚。',
          '修正 New API 一鍵填充邏輯，設定會直接寫入 New API 服務，不再走舊自訂介面。'
        ]
      },
      'ja-JP': {
        title: 'GitHub ページ翻訳とサービス選択の改善',
        items: [
          'GitHub 検索結果ページのリポジトリ説明が翻訳されない問題を修正し、フィルター、並び替えボタン、結果メタ情報は翻訳対象外のままにしました。',
          'GitHub Issue と Pull Request 一覧のタイトルが翻訳されない問題を修正し、ラベルと一覧メタ情報は元の表示を維持します。',
          'GitHub 検索ページ右側のスポンサー案内の翻訳位置を改善し、ProTip など無関係な領域に翻訳が出ないようにしました。',
          'Popup の翻訳サービス一覧を整理し、古い固定カスタムインターフェース項目を削除して、グループ名を分かりやすくしました。',
          'New API のワンクリック入力を修正し、設定が古いカスタムインターフェースではなく New API サービスへ直接保存されるようにしました。'
        ]
      }
    }
  },
  {
    version: '0.4.0',
    notes: {
      'zh-CN': {
        title: '识文内容结构优化',
        items: [
          '增强识文模式的内容单元识别，文章外的重点卡片和说明内容也能更稳定地翻译。',
          '修复可展开内容卡片的翻译时机和显示位置，折叠内容不再提前露出译文。',
          '优化 GitHub README 列表翻译，长列表会按条目显示译文，阅读更清晰。',
          '改进 CNN、Towards Data Science 等站点适配，首页标题和相关文章卡片不再漏翻。',
          '减少社交链接、分享区和作者信息的误翻译。'
        ]
      }
    }
  },
  {
    version: '0.3.1',
    notes: {
      'zh-CN': {
        title: '识文范围与页面兼容性修复',
        items: [
          '优化文章标题识别，CNN 等页面的正文标题可以一起翻译。',
          '改进动态内容翻译，展开后的正文会更稳定地进入翻译流程。',
          '增强 Reddit、GitHub 等页面的识文兜底与站点适配，减少漏翻和误翻。',
          '修复脚本源码被当作正文翻译的问题。'
        ]
      }
    }
  },
  {
    version: '0.3.0',
    notes: {
      'zh-CN': {
        title: '智能识文与交互体验升级',
        items: [
          '翻译范围改为“识文 / 全页”分段按钮，快速进行模式切换。',
          '智能模式更精准，自动跳过按钮、菜单等交互元素，减少干扰性译文。',
          '修复 GitHub 全文翻译不一致，About 侧边栏各条目不再出现部分原文、部分译文混排。',
          '设置页新增“关于只译”页面。',
          '支持一键刷新 AI 厂商模型列表。'
        ]
      }
    }
  },
  {
    version: '0.2.0',
    notes: {
      'zh-CN': {
        title: '双向互译与翻译稳定性优化',
        items: [
          '新增双向互译设置，可在默认目标语言和互译语言之间自动判断翻译方向。',
          'Popup 新增更新说明入口，后续版本的新功能可以在扩展内快速查看。',
          '优化 Reddit、CNN 等页面的全文翻译稳定性，减少空内容误翻译和重复译文。',
          '清理商店版运行时体验，减少无关调试信息对日常使用的干扰。'
        ]
      }
    }
  },
  {
    version: '0.1.0',
    notes: {
      'zh-CN': {
        title: '首个商店版本',
        items: [
          '支持网页全文翻译与划词翻译，阅读外语网页更顺手。',
          '新增 YouTube、Udemy、Coursera 等平台的视频字幕翻译。',
          '重做设置面板，支持按需启用翻译服务和管理自定义接口。'
        ]
      }
    }
  }
];

export function findReleaseNoteByVersion(
  version: string,
  localePreference?: string
): ResolvedReleaseNote | null {
  const releaseNote = releaseNotes.find((item) => item.version === version);
  if (!releaseNote) return null;

  const preferredLocale = normalizeReleaseNoteLocale(localePreference);
  const fallback = resolveLocalizedReleaseNote(releaseNote, preferredLocale)
    ?? resolveLocalizedReleaseNote(releaseNote, releaseNoteFallbackLocale)
    ?? resolveFirstLocalizedReleaseNote(releaseNote);

  if (!fallback) return null;

  return {
    version: releaseNote.version,
    locale: fallback.locale,
    title: fallback.note.title,
    items: fallback.note.items
  };
}

export async function syncReleaseNotesInstallState(
  reason: string | undefined,
  currentVersion: string
): Promise<void> {
  if (reason === 'install') {
    await Promise.all([
      storage.setItem(RELEASE_NOTES_INIT_KEY, true),
      storage.setItem(RELEASE_NOTES_SEEN_VERSION_KEY, currentVersion)
    ]);
    return;
  }

  if (reason === 'update') {
    const initialized = await storage.getItem(RELEASE_NOTES_INIT_KEY);
    if (initialized !== true && initialized !== 'true') {
      await storage.setItem(RELEASE_NOTES_INIT_KEY, true);
    }
  }
}

function resolveLocalizedReleaseNote(releaseNote: ReleaseNote, locale: ReleaseNoteLocale) {
  const note = releaseNote.notes[locale];
  return note ? { locale, note } : null;
}

function resolveFirstLocalizedReleaseNote(releaseNote: ReleaseNote) {
  for (const locale of releaseNoteLocales) {
    const localizedNote = resolveLocalizedReleaseNote(releaseNote, locale);
    if (localizedNote) return localizedNote;
  }
  return null;
}

function normalizeReleaseNoteLocale(localePreference?: string): ReleaseNoteLocale {
  if (!localePreference || localePreference === 'auto') return releaseNoteFallbackLocale;
  const normalized = localePreference.replace('_', '-').toLowerCase();

  if (normalized.startsWith('zh-tw') || normalized.startsWith('zh-hk') || normalized.startsWith('zh-hant')) {
    return 'zh-TW';
  }
  if (normalized.startsWith('zh')) return 'zh-CN';
  if (normalized.startsWith('ja')) return 'ja-JP';
  if (normalized.startsWith('en')) return 'en-US';

  return releaseNoteFallbackLocale;
}
