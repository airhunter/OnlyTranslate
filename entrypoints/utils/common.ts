// 防抖限流函数，可传递参数
import {franc} from "franc-min";

// 防抖限流函数，可传递参数
export function throttle<TArgs extends unknown[]>(fn: (...args: TArgs) => void, interval: number) {
    let last = 0; // 维护上次执行的时间
    return function (this: unknown, ...args: TArgs) {
        const now = Date.now();
        // 只有当前时间与上次执行时间差大于等于间隔时才执行
        if (now - last >= interval) {
            last = now;
            fn.apply(this, args);  // 使用 apply 来传递参数数组
        }
    };
}

// 简繁写法不同的高频字（简体 + 繁体）。只收录写法唯一的字，
// 后、里、台、干、着、系等在繁体中同样常用的字会造成误判，不收录。
const CHINESE_SCRIPT_PAIRS = (
    '这這 个個 们們 来來 说說 会會 为為 国國 时時 对對 与與 开開 发發 过過 还還 点點 经經 问問 种種 实實 现現 ' +
    '从從 应應 动動 体體 关關 长長 页頁 资資 数數 电電 网網 机機 无無 见見 间間 话話 让讓 给給 进進 业業 东東 ' +
    '车車 书書 样樣 听聽 头頭 觉覺 线線 号號 处處 习習 员員 题題 认認 语語 读讀 写寫 错錯 学學 门門 华華 风風 ' +
    '边邊 运運 别別 设設 两兩 远遠 义義 谁誰 达達 单單 农農 产產 万萬 专專 严嚴 举舉 乐樂 买買 乱亂 争爭 亚亞 ' +
    '亲親 亿億 仅僅 价價 众眾 优優 传傳 伤傷 际際 陆陸 队隊 阳陽 随隨 险險 难難 鸡雞 鱼魚 鸟鳥 马馬 龙龍 广廣 ' +
    '张張 归歸 录錄 忆憶 怀懷 态態 总總 惊驚 战戰 户戶 执執 扩擴 护護 报報 担擔 拥擁 择擇 换換 据據 敌敵 断斷 ' +
    '旧舊 显顯 术術 杀殺 杂雜 权權 条條 极極 构構 标標 树樹 桥橋 检檢 楼樓 欢歡 毕畢 气氣 汉漢 没沒 济濟 测測 ' +
    '温溫 湾灣 满滿 灯燈 灵靈 热熱 爱愛 状狀 独獨 环環 画畫 疗療 盖蓋 监監 码碼 确確 离離 积積 称稱 稳穩 竞競 ' +
    '笔筆 简簡 类類 级級 纪紀 约約 红紅 纸紙 练練 组組 细細 终終 结結 绝絕 统統 继繼 续續 维維 绿綠 编編 罗羅 ' +
    '职職 联聯 胜勝 脑腦 脸臉 艺藝 节節 获獲 营營 虑慮 虽雖 补補 装裝 规規 视視 览覽 计計 讨討 训訓 议議 记記 ' +
    '讲講 许許 论論 访訪 证證 评評 识識 诉訴 词詞 译譯 试試 诗詩 询詢 该該 详詳 误誤 请請 课課 调調 谈談 谢謝 ' +
    '负負 财財 责責 败敗 货貨 质質 购購 费費 赛賽 转轉 轮輪 软軟 轻輕 载載 较較 输輸 连連 适適 选選 遗遺 邮郵 ' +
    '释釋 钱錢 铁鐵 银銀 链鏈 销銷 闭閉 闻聞 阅閱 阵陣 阴陰 陈陳 隐隱 须須 顺順 预預 领領 频頻 颜顏 额額 飞飛 ' +
    '饭飯 馆館 验驗 鲜鮮'
).split(' ');
const SIMPLIFIED_ONLY_CHARS = new Set(CHINESE_SCRIPT_PAIRS.map(pair => pair[0]));
const TRADITIONAL_ONLY_CHARS = new Set(CHINESE_SCRIPT_PAIRS.map(pair => pair[1]));

// franc 只能识别出“中文”，按简繁专用字的多少区分；无法判断时沿用简体。
export function detectChineseScript(text: string): 'zh-Hans' | 'zh-Hant' {
    let simplified = 0;
    let traditional = 0;
    for (const char of text) {
        if (SIMPLIFIED_ONLY_CHARS.has(char)) simplified++;
        else if (TRADITIONAL_ONLY_CHARS.has(char)) traditional++;
    }
    return traditional > simplified ? 'zh-Hant' : 'zh-Hans';
}

// 输出标准的语言类型，franc 只返回最可信的结果，francAll 返回所有结果并包含确信度
export function detectlang(origin: string): string {
    const find = franc(origin, {minLength: 0});
    // 返回对应的标准语言代码
    switch (find) {
        case "cmn":
            return detectChineseScript(origin);
        case "eng":
            return "en";
        case "jpn":
            return "ja";
        case "kor":
            return "ko";
        case "fra":
            return "fr";
        case "rus":
            return "ru";
        case "spa":
            return "es";
        case "deu":
            return "de";
        case "por":
            return "pt";
        case "ita":
            return "it";
        case "ind":
            return "id";
        case "vie":
            return "vi";
        default:
            return find; // 返回其他语言的识别结果
    }
}

// 获取触摸点的中心位置
export function getCenterPoint(touches: TouchList, point: number): { x: number, y: number } | undefined {
    // 检查触摸点数量是否等于指定的数量
    if (touches.length !== point) return;

    let centerX = 0;
    let centerY = 0;
    // 累加所有触摸点的坐标
    for (let i = 0; i < touches.length; i++) {
        centerX += touches[i].clientX;
        centerY += touches[i].clientY;
    }
    // 计算中心点坐标
    centerX /= touches.length;
    centerY /= touches.length;

    return {x: centerX, y: centerY};
}

// 按 selector 查找匹配的元素，返回匹配的元素或 false
export function findMatchingElement(element: Element, selector: string): Element | false {
    // 检查当前元素是否匹配传入的选择器
    if (element.matches(selector)) return element;

    // 遍历父元素，直到找到匹配的元素或没有父元素
    let parent = element.parentElement;
    while (parent) {
        if (parent.matches(selector)) return parent;
        parent = parent.parentElement;
    }

    return false; // 未找到匹配元素
}
