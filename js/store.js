// 本机持久化：收藏、分组、试字与对比状态

const PREFIX = 'multitype:v1:';

export function loadState(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}

export function saveState(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); }
  catch { /* 存储不可用时静默降级为内存状态 */ }
}

export const PRESETS = [
  { id: 'default', label: '默认', text: '字谈字畅，见字如面。\nThe quick brown fox jumps over the lazy dog. 0123456789' },
  { id: 'lanting', label: '兰亭序', text: '永和九年，岁在癸丑，暮春之初，会于会稽山阴之兰亭，修禊事也。群贤毕至，少长咸集。' },
  { id: 'tang', label: '唐诗', text: '春眠不觉晓，处处闻啼鸟。夜来风雨声，花落知多少。' },
  { id: 'hant', label: '繁体', text: '漢語龍門車書東絲馬鳥風飛雲，歲月靜好，現世安穩。' },
  { id: 'radicals', label: '偏旁部首', text: '氵扌亻木火土金水日月山川艹宀辶阝讠纟钅饣⺮' },
  { id: 'strokes', label: '基本笔画', text: '一 丨 丿 丶 乙 亅 乛 𠃍 ㇀ ㇑ ㇓ ㇔ ㇆' },
  { id: 'punct', label: '标点', text: '，。、；：？！「」『』（）【】《》——……·～·‘’“”' },
  { id: 'numbers', label: '数字', text: '0123456789  一二三四五六七八九十  壹贰叁肆伍陆柒捌玖拾  ①②③⑩  ½ ¾ ⅓' },
  { id: 'mix', label: '中西混排', text: 'Design 设计是一场关于 details 细节 的漫长对话，从 Aa 到 汉字，从 0 到 100%。' },
  { id: 'ja', label: '日文', text: 'あいうえお アイウエオ 漢字仮名交じり文、四季の移ろいを感じる。' },
  { id: 'ko', label: '韩文', text: '한글 가나다라마바사 아자차카타파하 글자의 아름다움' },
  { id: 'glyph', label: '字形测试', text: '永 国 书 马 鸟 风 飞 云 龙 门 车 东 丝 齿 龘 𠮷 𠀀' },
];
