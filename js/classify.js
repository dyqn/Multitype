// 字体风格 / 语言 / 特征推断，以及 OpenType 特性说明

export const STYLE_OPTIONS = [
  { id: 'sans', label: '黑体' },
  { id: 'serif', label: '宋体' },
  { id: 'kai', label: '楷体' },
  { id: 'fangsong', label: '仿宋' },
  { id: 'rounded', label: '圆体' },
  { id: 'calligraphy', label: '书法体' },
  { id: 'display', label: '标题体' },
  { id: 'pixel', label: '像素体' },
  { id: 'other', label: '其他' },
];

export const SCRIPT_OPTIONS = [
  { id: 'sc', label: '简体中文' },
  { id: 'tc', label: '繁体中文' },
  { id: 'ja', label: '日文' },
  { id: 'ko', label: '韩文' },
  { id: 'latin', label: '西文' },
];

export const FEATURE_OPTIONS = [
  { id: 'variable', label: '可变字体' },
  { id: 'multiStyle', label: '多样式' },
  { id: 'monospace', label: '等宽' },
  { id: 'openSource', label: '开源' },
  { id: 'largeCharset', label: '大字符集（≥ 2 万字）' },
];

// 精确名称优先映射，避免名称不含风格词时被关键词误判
const EXACT_STYLE = {
  '思源黑体': 'sans', 'Source Han Sans': 'sans', 'Noto Sans CJK': 'sans',
  '思源宋体': 'serif', 'Source Han Serif': 'serif', 'Noto Serif CJK': 'serif',
  '方正兰亭黑': 'sans', '方正兰亭宋': 'serif', '方正书宋': 'serif',
  '方正黑体': 'sans', '方正仿宋': 'fangsong', '方正楷体': 'kai',
  '华文黑体': 'sans', '华文宋体': 'serif', '华文楷体': 'kai', '华文仿宋': 'fangsong',
  '华文圆体': 'rounded', '华文琥珀': 'display', '华文行楷': 'calligraphy',
  '微软雅黑': 'sans', 'Microsoft YaHei': 'sans', '宋体': 'serif', 'SimSun': 'serif',
  '新宋体': 'serif', 'NSimSun': 'serif', '黑体': 'sans', 'SimHei': 'sans',
  '楷体': 'kai', 'KaiTi': 'kai', '仿宋': 'fangsong', 'FangSong': 'fangsong',
  '苹方': 'sans', 'PingFang SC': 'sans', '苹方-简': 'sans',
  '冬青黑体': 'sans', 'Hiragino Sans GB': 'sans', 'Hiragino Sans': 'sans',
  '思源柔黑': 'rounded', 'Source Han Rounded': 'rounded',
  '霞鹜文楷': 'kai', 'LXGW WenKai': 'kai', '霞鹜新晰黑': 'sans',
  '阿里巴巴普惠体': 'sans', '阿里妈妈方圆体': 'rounded',
  '得意黑': 'display', 'Smiley Sans': 'display',
  '站酷快乐体': 'display', '站酷庆科黄油体': 'rounded',
  '蒙纳简黑体': 'sans', '造字工房力黑': 'display',
};

// 按优先级排列的风格关键词
const STYLE_KEYWORDS = [
  ['pixel', /pixel|点阵|像素|bitmap|8bit|8-bit|dot\s*matrix/i],
  ['calligraphy', /callig|书法|行楷|行书|草书|隶书|毛笔|handwrit|手写|brush|楷书|魏碑|碑/i],
  ['rounded', /round|圆体|圆黑|圆角|px|pop|rubber|丸ゴシック|maru/i],
  ['fangsong', /fangsong|仿宋|仿宋体/i],
  ['kai', /kai(?:ti)?|楷体|楷书|kaiti|mincho?\s*kai/i],
  ['serif', /serif|song|宋体|宋|明体|明朝|mincho|ming|宋刻|source\s*han\s*serif|noto\s*serif|times|georgia|garamond|baskerville|didot|bodoni/i],
  ['display', /display|标题|美术|艺术|装饰|show|poster|海报|heavy|black|ultra|impact|comic|卡通|综艺|快乐|琥珀/i],
  ['sans', /sans|黑体|黑|ゴシック|gothic|hei(?:ti)?|yahei|pingfang|heiti|helvetica|arial|inter|roboto|noto\s*sans|source\s*han\s*sans|futura|avenir|montserrat|ubuntu/i],
];

const OPEN_SOURCE = /noto|source\s*han|思源|霞鹜|lxgw|阿里|Alibaba|得意黑|Smiley|站酷|zcool|wenquanyi|文泉驿|sarasa|更纱|Maple|SF\s*Mono|DejaVu|Liberation|Ubuntu|Inter|Roboto|Open\s*Sans|IBM\s*Plex|OFL|开源|GPL|Apache|MIT/i;

const MONO = /mono|等宽|代码|code|courier|consolas|menlo|source\s*code|sarasa\s*mono|JetBrains/i;

export function inferStyle(name, fullName = '') {
  const text = `${name} ${fullName}`;
  for (const [key, value] of Object.entries(EXACT_STYLE)) {
    if (text.includes(key)) return value;
  }
  for (const [style, re] of STYLE_KEYWORDS) {
    if (re.test(text)) return style;
  }
  return 'other';
}

export function inferOpenSource(name, license = '') {
  return OPEN_SOURCE.test(`${name} ${license}`) || /OFL|Open Font License|Apache|GPL|MIT/i.test(license);
}

export function inferMonospace(font) {
  return MONO.test(`${font.family || ''} ${font.postscriptName || ''}`) || font.isFixedPitch === true;
}

// 根据代表字命中率推断支持的书写系统
export function inferScripts(font, samples) {
  const result = new Set();
  if (!samples) return ['latin'];
  for (const [id, text] of Object.entries(samples)) {
    const chars = Array.from(text);
    let hit = 0;
    for (const ch of chars) {
      if (font.hasGlyph(ch.codePointAt(0))) hit++;
    }
    if (hit / chars.length >= 0.55) result.add(id);
  }
  if (result.size === 0) result.add('latin');
  return Array.from(result);
}

export function inferFeatures(font, scripts, totalChars) {
  const set = new Set();
  if (font.variableAxes && font.variableAxes.length) set.add('variable');
  if (font.styleCount > 1) set.add('multiStyle');
  if (inferMonospace(font)) set.add('monospace');
  if (inferOpenSource(font.family, font.licenseText)) set.add('openSource');
  if (totalChars >= 20000) set.add('largeCharset');
  return set;
}

export const OT_FEATURES = {
  liga: ['标准连字', '把 fi、ff 等常见字母组合替换为连写字形，让阅读更自然。'],
  clig: ['上下文连字', '在特定上下文中启用的连字形式。'],
  dlig: ['自由连字', '装饰性或非常规的连字，默认通常关闭。'],
  hlig: ['历史连字', '还原历史手写或印刷传统的连字形式。'],
  calt: ['上下文替换', '根据前后字符自动选择更合适的字形，常用于手写体和代码字体。'],
  rlig: ['必需连字', '阿拉伯文等书写系统正确成词所必需的连字。'],
  ccmp: ['字符合成与分解', '把基础字与附加符合成为单一字形，保证复杂文字正确显示。'],
  locl: ['本地化字形', '按地区语言切换字形，例如简体与繁体、日文与中文的异体字。'],
  kern: ['字距调整', '针对特定字对微调间距，例如 AV、To。'],
  mark: ['附加符定位', '把声调、重音等附加符定位到基础字上。'],
  mkmk: ['附加符叠加', '处理多个附加符同时出现时的相互位置。'],
  smcp: ['小型大写', '用小型大写字母替代小写字母，常用于标题与缩写。'],
  c2sc: ['全小型大写', '把大写和小写都转换为小型大写字母。'],
  onum: ['旧式数字', '数字具有高低不齐的升降部，与正文小写字母更协调。'],
  lnum: ['等高数字', '所有数字统一高度，适合表格与正文混排。'],
  tnum: ['等宽数字', '每个数字占相同宽度，便于表格纵向对齐。'],
  pnum: ['比例数字', '按数字实际宽度排版，比等宽数字更紧凑。'],
  frac: ['分数', '把 1/2 之类的斜杠写法替换为真正的上下排分数。'],
  zero: ['带斜线零', '给数字 0 加斜线或点，区分字母 O。'],
  sups: ['上标', '把数字或字母排为上标。'],
  subs: ['下标', '把数字或字母排为下标。'],
  ordn: ['序数词', '把 1st、2nd 中的字母排为上标。'],
  case: ['大小写形式', '按区域大小写规则转换字形。'],
  titl: ['标题字形', '为大标题设计的特殊字形。'],
  salt: ['风格替代', '提供一套可选的风格化字形。'],
  aalt: ['全部替代', '汇总该字形所有可用替代形式的入口特性。'],
  hist: ['历史字形', '采用历史时期的字形写法。'],
  styl: ['风格集', '切换整套设计风格。'],
  swsh: ['花体字', '提供装饰性更强的花体字形。'],
  cswh: ['上下文花体', '按上下文自动使用花体字形。'],
  vert: ['竖排字形', '竖排时替换标点、括号等为竖排专用字形。'],
  vrt2: ['竖排替代', '竖排时的第二套替代字形。'],
  vpal: ['竖排比例间距', '竖排文字按实际字宽调整间距。'],
  valt: ['竖排替代形式', '竖排时使用的字形变体。'],
  pkna: ['竖排假名', '竖排日文中调整假名位置。'],
  vhal: ['竖排半角', '竖排时调整半角字符位置。'],
  palt: ['比例间距', '按字形实际宽度压缩标点等字符的空白。'],
  half: ['半角字形', '把全角假名转换为半角形式。'],
  fwid: ['全角字形', '把半角字符转换为全角形式。'],
  hwid: ['半角字形', '把全角字符转换为半角形式。'],
  pwid: ['比例宽度', '把等宽字符转为比例宽度。'],
  ss01: ['风格集 1', '设计师提供的第 1 组可选字形风格，可通过 CSS font-feature-settings 开启。'],
  ss02: ['风格集 2', '设计师提供的第 2 组可选字形风格。'],
  ss03: ['风格集 3', '设计师提供的第 3 组可选字形风格。'],
  ss04: ['风格集 4', '设计师提供的第 4 组可选字形风格。'],
  ss05: ['风格集 5', '设计师提供的第 5 组可选字形风格。'],
  ss06: ['风格集 6', '设计师提供的第 6 组可选字形风格。'],
  ss07: ['风格集 7', '设计师提供的第 7 组可选字形风格。'],
  ss08: ['风格集 8', '设计师提供的第 8 组可选字形风格。'],
  ss09: ['风格集 9', '设计师提供的第 9 组可选字形风格。'],
  ss10: ['风格集 10', '设计师提供的第 10 组可选字形风格。'],
  ss11: ['风格集 11', '设计师提供的第 11 组可选字形风格。'],
  ss12: ['风格集 12', '设计师提供的第 12 组可选字形风格。'],
  ss13: ['风格集 13', '设计师提供的第 13 组可选字形风格。'],
  ss14: ['风格集 14', '设计师提供的第 14 组可选字形风格。'],
  ss15: ['风格集 15', '设计师提供的第 15 组可选字形风格。'],
  ss16: ['风格集 16', '设计师提供的第 16 组可选字形风格。'],
  ss17: ['风格集 17', '设计师提供的第 17 组可选字形风格。'],
  ss18: ['风格集 18', '设计师提供的第 18 组可选字形风格。'],
  ss19: ['风格集 19', '设计师提供的第 19 组可选字形风格。'],
  ss20: ['风格集 20', '设计师提供的第 20 组可选字形风格。'],
};

export function describeFeature(tag) {
  const entry = OT_FEATURES[tag];
  if (entry) return { tag, title: entry[0], desc: entry[1] };
  if (/^cv\d{2}$/.test(tag)) {
    return { tag, title: `字符变体 ${tag.slice(2)}`, desc: '为单个字符提供的可选字形变体，可通过 CSS font-feature-settings 单独启用。' };
  }
  if (/^ss\d{2}$/.test(tag)) {
    return { tag, title: `风格集 ${tag.slice(2)}`, desc: '设计师提供的可选字形风格集。' };
  }
  return { tag, title: tag, desc: 'OpenType 排版特性。' };
}
